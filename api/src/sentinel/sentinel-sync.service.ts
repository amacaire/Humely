import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, lt, ne, notInArray, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { sentinelAgentChunks, sentinelConnections, sentinelIdentities, sentinelPrivileges, sentinelSyncRuns } from '../db/schema';
import { MicrosoftIntegrationError } from '../integrations/microsoft/microsoft-errors';
import { NotificationsService } from '../notifications/notifications.service';
import { groupKeys } from '../notifications/notification-rules';
import { collectEntra, type EntraSnapshot } from './connectors/entra-collector';
import { EntraGraphClient } from './connectors/entra-graph.client';
import { adSignals, effectivelyEnabled, MAX_CHUNKS_PER_RUN, protectedUsersMembers, resolveAdPrivileges, sensitiveGroupGaps, serviceAccountCertainty, type AdChunk, type AdCompletion, type AdGroupPayload, type AdUserPayload } from './engine/ad-protocol';
import { permissionRefusal, unexpectedPermissions } from './engine/entra-normalize';
import type { Coverage, DatasetCoverage, DatasetKey, EntraPosture } from './engine/types';
import { REPEATED_TIMEOUT_ALERT, repeatedTimeoutAlert } from './engine/run-health';
import { SentinelAnalysisService } from './sentinel-analysis.service';
import { sentinelMicrosoftConfig } from './sentinel.config';

/** A run that never reported back (worker crash, agent gone) stops blocking its connection after this delay. */
export const STALE_RUN_MS = 30 * 60_000;
/** Stage of a run being ended: claimed by one caller of finish(), never two. */
const FINISHING = 'FINISHING';
/** Chunks read at a time when processing an upload. */
const CHUNK_PAGE = 50;
const UNIQUE_VIOLATION = '23505';
const BATCH = 500;

function chunks<T>(items: T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Raised inside a store transaction when the connection was disconnected meanwhile: the run ends without storing anything (FUN-12). */
class ConnectionGoneError extends Error {}

/** The previous date of a complete read survives a failed one: "last known good" stays visible and honest. */
export function mergeCoverage(previous: Coverage, next: Coverage): Coverage {
  const merged: Coverage = { ...previous };
  for (const [key, value] of Object.entries(next) as Array<[DatasetKey, DatasetCoverage]>) {
    merged[key] = { ...value, lastCompleteAt: value.status === 'COMPLETE' ? value.collectedAt ?? null : previous[key]?.lastCompleteAt ?? null };
  }
  return merged;
}

export type RunOutcome = 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
/** Without the inventory there is nothing to hold the rest; any other gap makes the run partial. */
export function runOutcome(coverage: Coverage, inventoryKey: 'users' | 'adUsers'): RunOutcome {
  const inventory = coverage[inventoryKey]?.status;
  if (inventory !== 'COMPLETE' && inventory !== 'PARTIAL') return 'FAILED';
  return Object.values(coverage).every((c) => c?.status === 'COMPLETE') ? 'SUCCEEDED' : 'PARTIAL';
}

/**
 * The life of a collection: claim, collect, store only what the collection really saw, then analyse. Every read and write carries the organisation stated by the job, and the job's run is
 * looked up inside that organisation before anything starts.
 */
@Injectable()
export class SentinelSyncService {
  private readonly logger = new Logger(SentinelSyncService.name);
  private graphClient: EntraGraphClient | null = null;

  constructor(
    private readonly database: DatabaseService,
    private readonly analysis: SentinelAnalysisService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db() {
    return this.database.client;
  }

  graph(): EntraGraphClient {
    const config = sentinelMicrosoftConfig();
    if (!config) throw new MicrosoftIntegrationError('NOT_CONFIGURED', 503);
    if (!this.graphClient) this.graphClient = new EntraGraphClient(config, undefined, undefined, undefined, (message) => this.logger.warn(message));
    return this.graphClient;
  }

  async activeConnection(organizationId: string, connectionId: string) {
    const [connection] = await this.db.select().from(sentinelConnections).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.status, 'ACTIVE')));
    if (!connection) throw new AppException('CONNECTION_NOT_FOUND', 'Cet environnement n’est pas connecté à votre organisation.', HttpStatus.NOT_FOUND);
    return connection;
  }

  /** Creates the run if none is live. The unique partial index is the real lock: it holds across processes. */
  async createRun(organizationId: string, connectionId: string, trigger: 'MANUAL' | 'AUTO' | 'AGENT', createdBy: string | null, agentId: string | null = null, status: 'QUEUED' | 'RUNNING' = 'QUEUED') {
    await this.releaseStaleRuns(organizationId, connectionId);
    const now = new Date();
    try {
      const [run] = await this.db.insert(sentinelSyncRuns).values({ organizationId, connectionId, trigger, status, createdBy, agentId, startedAt: status === 'RUNNING' ? now : null, lastActivityAt: now }).returning();
      await this.db.update(sentinelConnections).set({ syncStatus: status, syncStartedAt: now, updatedAt: now }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
      return run;
    } catch (error) {
      if ((error as { code?: string; cause?: { code?: string } }).code === UNIQUE_VIOLATION || (error as { cause?: { code?: string } }).cause?.code === UNIQUE_VIOLATION) throw new AppException('SYNC_IN_PROGRESS', 'Une collecte est déjà en cours pour cet environnement.', HttpStatus.CONFLICT);
      throw error;
    }
  }

  /**
   * Crash recovery: a run silent for longer than the delay is failed, with a code saying why, and never counts as a success. Silent means no sign of life
   * (chunk, completion, stage), not old: a large upload or a busy queue keeps its run alive (FUN-04).
   */
  async releaseStaleRuns(organizationId?: string, connectionId?: string) {
    const cutoff = new Date(Date.now() - STALE_RUN_MS);
    const stale = await this.db.select({ id: sentinelSyncRuns.id, organizationId: sentinelSyncRuns.organizationId, connectionId: sentinelSyncRuns.connectionId }).from(sentinelSyncRuns).where(and(
      inArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING']),
      sql`coalesce(${sentinelSyncRuns.lastActivityAt}, ${sentinelSyncRuns.createdAt}) < ${cutoff.toISOString()}`,
      ...(organizationId ? [eq(sentinelSyncRuns.organizationId, organizationId)] : []),
      ...(connectionId ? [eq(sentinelSyncRuns.connectionId, connectionId)] : []),
    ));
    for (const run of stale) await this.finish(run.organizationId, run.id, run.connectionId, 'FAILED', 'RUN_TIMED_OUT', {});
    return stale.length;
  }

  private async setStage(organizationId: string, runId: string, stage: string) {
    await this.db.update(sentinelSyncRuns).set({ stage, lastActivityAt: new Date() }).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, organizationId), inArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING'])));
  }

  /**
   * Ends a run. The analysis runs before the run says it is over: whoever sees "finished" reads the results of this collection, never those of the previous one. An analysis that fails is reported on the run.
   */
  private async finish(organizationId: string, runId: string, connectionId: string, status: RunOutcome, errorCode: string | null, counts: Record<string, unknown>, coverage: Coverage = {}) {
    const now = new Date();
    // Only one ending per run (FUN-04, FUN-12): the time-out sweep, a disconnection and the worker can all try to end the same run. The first to claim it
    // ends it; a run already ended (or being ended) is never rewritten, so a late success cannot overwrite a time-out or a disconnection, nor the reverse.
    const [claimed] = await this.db.update(sentinelSyncRuns).set({ stage: FINISHING, lastActivityAt: now })
      .where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, organizationId), inArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING']), or(isNull(sentinelSyncRuns.stage), ne(sentinelSyncRuns.stage, FINISHING))))
      .returning({ id: sentinelSyncRuns.id });
    if (!claimed) {
      this.logger.warn(`sentinel run already ended, not rewritten (org=${organizationId}, run=${runId}, wanted=${status}${errorCode ? `/${errorCode}` : ''})`);
      await this.db.delete(sentinelAgentChunks).where(and(eq(sentinelAgentChunks.runId, runId), eq(sentinelAgentChunks.organizationId, organizationId)));
      return;
    }
    if (status === 'FAILED' && Object.keys(coverage).length === 0) coverage = await this.failureCoverage(organizationId, connectionId, errorCode, now);
    const [before] = await this.db.select({ label: sentinelConnections.label, lastRunStatus: sentinelConnections.lastRunStatus }).from(sentinelConnections).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    await this.db.update(sentinelConnections).set({ syncStatus: 'IDLE', syncStartedAt: null, lastRunAt: now, lastRunStatus: status, lastErrorCode: errorCode, ...(status === 'SUCCEEDED' || status === 'PARTIAL' ? { lastSuccessAt: now } : {}), updatedAt: now }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    let finalStatus: RunOutcome = status;
    let finalCode = errorCode;
    try {
      await this.analysis.analyse(organizationId);
    } catch (error) {
      this.logger.error(`sentinel analysis failed (org=${organizationId}, run=${runId}): ${(error as Error).name}`);
      if (status === 'SUCCEEDED') finalStatus = 'PARTIAL';
      finalCode = errorCode ?? 'ANALYSIS_FAILED';
      await this.db.update(sentinelConnections).set({ lastRunStatus: finalStatus, lastErrorCode: finalCode }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    }
    await this.db.update(sentinelSyncRuns).set({ status: finalStatus, errorCode: finalCode, counts, coverage, stage: null, finishedAt: new Date() })
      .where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.stage, FINISHING), inArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING'])));
    // Whatever the outcome (success, failure, time-out), the uploaded inventory has served its purpose: it is erased here, not left behind (SEC-06).
    await this.db.delete(sentinelAgentChunks).where(and(eq(sentinelAgentChunks.runId, runId), eq(sentinelAgentChunks.organizationId, organizationId)));
    await this.warnIfFailing(organizationId, connectionId, before, finalStatus);
    if (finalCode === 'RUN_TIMED_OUT') await this.warnIfLostAgain(organizationId, connectionId, before?.label ?? '');
  }

  /** A collection that starts failing is told once, to those who manage the connections — not at every retry, and not when the one before had failed too. The existing findings are not resolved by a failure, which the message says. Never throws. */
  private async warnIfFailing(organizationId: string, connectionId: string, before: { label: string; lastRunStatus: string | null } | undefined, status: RunOutcome) {
    if (status !== 'FAILED' || !before || before.lastRunStatus === 'FAILED') return;
    try {
      await this.notifications.notifyUsersWithPermission(organizationId, 'sentinel.connections.manage', {
        type: 'SENTINEL_ATTENTION',
        title: `Sentinel : la collecte « ${before.label} » a échoué`,
        body: 'Les constats existants ne sont pas résolus tant qu’une collecte complète n’a pas réussi. Ouvrez la connexion pour voir la cause.',
        link: '/sentinel/connections',
        groupKey: groupKeys.sentinelRun(connectionId),
      });
    } catch (error) {
      this.logger.warn(`sentinel failure notification not sent (org=${organizationId}): ${(error as Error).name}`);
    }
  }

  /**
   * FUN-18: the first failure is told once (warnIfFailing); after that a failing connection stays silent. Runs lost again and again mean nothing reaches
   * Humely any more: that is told too, once per streak, and logged as an error for the operators. Never throws.
   */
  private async warnIfLostAgain(organizationId: string, connectionId: string, label: string) {
    try {
      const recent = await this.db.select({ errorCode: sentinelSyncRuns.errorCode }).from(sentinelSyncRuns)
        .where(and(eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.connectionId, connectionId), notInArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING'])))
        .orderBy(desc(sentinelSyncRuns.createdAt)).limit(REPEATED_TIMEOUT_ALERT + 1);
      if (!repeatedTimeoutAlert(recent.map((r) => r.errorCode))) return;
      this.logger.error(`sentinel: ${REPEATED_TIMEOUT_ALERT} runs lost in a row (org=${organizationId}, connection=${connectionId}): check the agent or the Sentinel worker`);
      await this.notifications.notifyUsersWithPermission(organizationId, 'sentinel.connections.manage', {
        type: 'SENTINEL_ATTENTION',
        title: `Sentinel : plus aucune collecte n’aboutit pour « ${label} »`,
        body: `Les ${REPEATED_TIMEOUT_ALERT} dernières collectes n’ont jamais rendu de résultat. Vérifiez que l’agent tourne et peut joindre Humely. Les constats existants ne sont pas mis à jour.`,
        link: '/sentinel/connections',
        groupKey: `${groupKeys.sentinelRun(connectionId)}:lost`,
      });
    } catch (error) {
      this.logger.warn(`sentinel lost-run notification not sent (org=${organizationId}): ${(error as Error).name}`);
    }
  }

  /** A run that died before reading anything still has to reach the controls: every dataset of the connection reads ERROR until a collection says otherwise. */
  private async failureCoverage(organizationId: string, connectionId: string, errorCode: string | null, now: Date): Promise<Coverage> {
    const [connection] = await this.db.select({ kind: sentinelConnections.kind, coverage: sentinelConnections.coverage }).from(sentinelConnections).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    if (!connection) return {};
    const keys: DatasetKey[] = connection.kind === 'AD' ? ['adUsers', 'adGroups'] : ['users', 'mfaRegistration', 'signIn', 'roles', 'roleSchedules', 'caPolicies', 'securityDefaults', 'caGroups'];
    const failed: Coverage = Object.fromEntries(keys.map((key) => [key, { status: 'ERROR', count: 0, errorCode, collectedAt: now.toISOString() }]));
    await this.db.update(sentinelConnections).set({ coverage: mergeCoverage(connection.coverage as Coverage, failed) }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    return failed;
  }

  /** Worker entry point for a Microsoft collection. Idempotent: only a QUEUED run of this organisation can be claimed, once. */
  async runEntra(organizationId: string, runId: string) {
    const [run] = await this.db.update(sentinelSyncRuns).set({ status: 'RUNNING', startedAt: new Date(), lastActivityAt: new Date() }).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.status, 'QUEUED'))).returning();
    if (!run) return;
    const [connection] = await this.db.select().from(sentinelConnections).where(and(eq(sentinelConnections.id, run.connectionId), eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.status, 'ACTIVE'), eq(sentinelConnections.kind, 'ENTRA')));
    if (!connection?.tenantId) {
      await this.finish(organizationId, runId, run.connectionId, 'FAILED', 'CONNECTION_NOT_FOUND', {});
      return;
    }
    try {
      const client = this.graph();
      const now = new Date();
      const granted = await client.grantedPermissions(connection.tenantId);
      // SEC-07: refused if the token carries anything beyond the allow-list. A token that cannot be read is a failure (thrown, caught below), never a pass.
      const refusal = permissionRefusal(granted);
      if (refusal) {
        // The contract is read-only and minimal. A token that could do more is not used, even to read.
        await this.finish(organizationId, runId, connection.id, 'FAILED', refusal, { unexpectedPermissions: unexpectedPermissions(granted) });
        return;
      }
      const snapshot = await collectEntra(client, connection.tenantId, now, (stage) => void this.setStage(organizationId, runId, stage).catch(() => undefined));
      await this.setStage(organizationId, runId, 'STORING');
      const counts = await this.storeEntraSnapshot(organizationId, connection, snapshot, granted, now);
      const coverage = snapshot.coverage;
      const outcome = snapshot.fatalErrorCode ? 'FAILED' : runOutcome(coverage, 'users');
      await this.finish(organizationId, runId, connection.id, outcome, snapshot.fatalErrorCode ?? (outcome === 'FAILED' ? coverage.users?.errorCode ?? 'COLLECTION_FAILED' : null), counts, coverage);
    } catch (error) {
      const code = error instanceof MicrosoftIntegrationError ? error.code : error instanceof ConnectionGoneError ? 'CONNECTION_REVOKED' : 'COLLECTION_FAILED';
      this.logger.error(`sentinel entra run failed (org=${organizationId}, run=${runId}, code=${code})`);
      await this.finish(organizationId, runId, run.connectionId, 'FAILED', code, {});
    }
  }

  /** Stores what was seen and only that: a dataset that failed leaves the earlier values in place, and the coverage says they are not today's. */
  private async storeEntraSnapshot(organizationId: string, connection: typeof sentinelConnections.$inferSelect, snapshot: EntraSnapshot, granted: string[] | null, now: Date) {
    const { coverage } = snapshot;
    const readable = (key: DatasetKey) => coverage[key]?.status === 'COMPLETE' || coverage[key]?.status === 'PARTIAL';
    const counts = { users: snapshot.users.length, mfa: snapshot.mfa.size, privileges: snapshot.privileges.length, markedMissing: 0 };

    await this.db.transaction(async (tx) => {
      // FUN-12: the connection may have been disconnected while this collection ran. Locked and re-read here: nothing is stored into a revoked connection.
      const [live] = await tx.select({ status: sentinelConnections.status }).from(sentinelConnections).where(and(eq(sentinelConnections.id, connection.id), eq(sentinelConnections.organizationId, organizationId))).for('update');
      if (live?.status !== 'ACTIVE') throw new ConnectionGoneError();
      const known = await tx.select().from(sentinelIdentities).where(and(eq(sentinelIdentities.organizationId, organizationId), eq(sentinelIdentities.connectionId, connection.id)));
      const previous = new Map(known.map((row) => [row.sourceObjectId, row]));

      const userValues = snapshot.users.map((user) => {
        const before = previous.get(user.sourceObjectId);
        const facts = snapshot.mfa.get(user.sourceObjectId);
        // COMPLETE report without this person: their state is unknown, not unchanged. PARTIAL or unreadable: what was known stays, with its date.
        const mfa = facts ?? (coverage.mfaRegistration?.status === 'COMPLETE' ? { status: 'UNKNOWN' as const, capable: null, methods: null } : null);
        const activityRead = readable('signIn') && user.lastActivityAt !== undefined;
        return {
          organizationId, connectionId: connection.id, source: 'ENTRA', sourceObjectId: user.sourceObjectId, kind: user.kind, displayName: user.displayName, principalName: user.principalName, accountName: user.accountName,
          enabled: user.enabled, sid: user.sid, immutableId: user.immutableId, syncedFromOnPrem: user.syncedFromOnPrem, onPremDomain: user.onPremDomain, createdAtSource: user.createdAtSource,
          lastActivityAt: activityRead ? user.lastActivityAt ?? null : before?.lastActivityAt ?? null,
          lastActivitySource: activityRead ? (user.lastActivityAt ? 'ENTRA_SIGN_IN' : null) : before?.lastActivitySource ?? null,
          activityObservedAt: activityRead ? now : before?.activityObservedAt ?? null,
          mfaStatus: mfa?.status ?? before?.mfaStatus ?? 'UNKNOWN',
          mfaCapable: mfa ? mfa.capable : before?.mfaCapable ?? null,
          mfaMethods: mfa ? mfa.methods : before?.mfaMethods ?? null,
          mfaObservedAt: mfa ? now : before?.mfaObservedAt ?? null,
          lastSeenAt: now,
          missingSince: null,
        };
      });
      const servicePrincipalValues = snapshot.servicePrincipals.map((sp) => ({
        organizationId, connectionId: connection.id, source: 'ENTRA', sourceObjectId: sp.objectId, kind: 'SERVICE_PRINCIPAL', displayName: sp.displayName, principalName: null, accountName: null,
        enabled: null, sid: null, immutableId: null, syncedFromOnPrem: null, onPremDomain: null, createdAtSource: null, lastActivityAt: null, lastActivitySource: null, activityObservedAt: null,
        mfaStatus: 'NOT_VERIFIABLE', mfaCapable: null, mfaMethods: null, mfaObservedAt: null, lastSeenAt: now, missingSince: null,
      }));
      const upsertSet = { kind: sqlExcluded('kind'), displayName: sqlExcluded('display_name'), principalName: sqlExcluded('principal_name'), accountName: sqlExcluded('account_name'), enabled: sqlExcluded('enabled'), sid: sqlExcluded('sid'), immutableId: sqlExcluded('immutable_id'), syncedFromOnPrem: sqlExcluded('synced_from_on_prem'), onPremDomain: sqlExcluded('on_prem_domain'), createdAtSource: sqlExcluded('created_at_source'), lastActivityAt: sqlExcluded('last_activity_at'), lastActivitySource: sqlExcluded('last_activity_source'), activityObservedAt: sqlExcluded('activity_observed_at'), mfaStatus: sqlExcluded('mfa_status'), mfaCapable: sqlExcluded('mfa_capable'), mfaMethods: sqlExcluded('mfa_methods'), mfaObservedAt: sqlExcluded('mfa_observed_at'), signals: sqlExcluded('signals'), serviceAccount: sqlExcluded('service_account'), lastSeenAt: sqlExcluded('last_seen_at'), missingSince: sqlExcluded('missing_since') };
      const identityIds = new Map<string, string>(known.map((row) => [row.sourceObjectId, row.id]));
      for (const batch of chunks([...userValues, ...servicePrincipalValues])) {
        const rows = await tx.insert(sentinelIdentities).values(batch).onConflictDoUpdate({ target: [sentinelIdentities.organizationId, sentinelIdentities.connectionId, sentinelIdentities.sourceObjectId], set: upsertSet }).returning({ id: sentinelIdentities.id, sourceObjectId: sentinelIdentities.sourceObjectId });
        for (const row of rows) identityIds.set(row.sourceObjectId, row.id);
      }

      // Only a complete inventory can say someone is gone; history stays, the account just stops counting.
      if (coverage.users?.status === 'COMPLETE') {
        const seen = new Set(snapshot.users.map((u) => u.sourceObjectId));
        const gone = known.filter((row) => row.kind !== 'SERVICE_PRINCIPAL' && !row.missingSince && !seen.has(row.sourceObjectId)).map((row) => row.id);
        for (const batch of chunks(gone)) await tx.update(sentinelIdentities).set({ missingSince: now }).where(and(eq(sentinelIdentities.organizationId, organizationId), inArray(sentinelIdentities.id, batch)));
        counts.markedMissing = gone.length;
      }

      const privilegeValues = snapshot.privileges.flatMap((p) => {
        const identityId = identityIds.get(p.principalObjectId);
        return identityId ? [{ organizationId, connectionId: connection.id, identityId, privilegeType: p.privilegeType, privilegeKey: p.privilegeKey, name: p.name, tier: p.tier, assignment: p.assignment, via: p.via, scope: p.scope, firstSeenAt: now, lastSeenAt: now }] : [];
      });
      await this.upsertPrivileges(tx, privilegeValues);
      if (coverage.roles?.status === 'COMPLETE') await tx.delete(sentinelPrivileges).where(and(eq(sentinelPrivileges.organizationId, organizationId), eq(sentinelPrivileges.connectionId, connection.id), lt(sentinelPrivileges.lastSeenAt, now)));

      const posture: EntraPosture = { ...(connection.posture as EntraPosture), ...snapshot.posture };
      const baseline = !connection.baselineAt && coverage.users?.status === 'COMPLETE' && coverage.roles?.status === 'COMPLETE';
      await tx.update(sentinelConnections).set({ coverage: mergeCoverage(connection.coverage as Coverage, coverage), posture, ...(granted ? { grantedPermissions: granted } : {}), ...(baseline ? { baselineAt: now } : {}), updatedAt: now }).where(and(eq(sentinelConnections.id, connection.id), eq(sentinelConnections.organizationId, organizationId)));
    });
    return counts;
  }

  private async upsertPrivileges(tx: Parameters<Parameters<DatabaseService['client']['transaction']>[0]>[0], values: Array<typeof sentinelPrivileges.$inferInsert>) {
    for (const batch of chunks(values)) {
      await tx.insert(sentinelPrivileges).values(batch).onConflictDoUpdate({ target: [sentinelPrivileges.organizationId, sentinelPrivileges.identityId, sentinelPrivileges.privilegeType, sentinelPrivileges.privilegeKey, sentinelPrivileges.assignment], set: { name: sqlExcluded('name'), tier: sqlExcluded('tier'), via: sqlExcluded('via'), scope: sqlExcluded('scope'), lastSeenAt: sqlExcluded('last_seen_at') } });
    }
  }

  /** Worker entry point for a finished agent upload. The completeness claimed by the agent is checked against what really arrived. */
  async processAgentRun(organizationId: string, runId: string) {
    const [run] = await this.db.update(sentinelSyncRuns).set({ stage: 'PROCESSING' }).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.status, 'RUNNING'), eq(sentinelSyncRuns.stage, 'RECEIVED'))).returning();
    if (!run) return;
    try {
      const [connection] = await this.db.select().from(sentinelConnections).where(and(eq(sentinelConnections.id, run.connectionId), eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.status, 'ACTIVE'), eq(sentinelConnections.kind, 'AD')));
      if (!connection) {
        await this.finish(organizationId, runId, run.connectionId, 'FAILED', 'CONNECTION_NOT_FOUND', {});
        return;
      }
      const completion = (run.counts as { completion?: AdCompletion }).completion;
      if (!completion) {
        await this.finish(organizationId, runId, connection.id, 'FAILED', 'NO_COMPLETION', {});
        return;
      }
      // Read a page of chunks at a time (PERF-02): the raw JSON of a page is dropped once merged, instead of the whole upload being held twice in memory.
      const users = new Map<string, AdUserPayload>();
      const groups = new Map<string, AdGroupPayload>();
      const seqs: number[] = [];
      for (let from = 0; from < MAX_CHUNKS_PER_RUN; from += CHUNK_PAGE) {
        const page = await this.db.select({ seq: sentinelAgentChunks.seq, payload: sentinelAgentChunks.payload }).from(sentinelAgentChunks)
          .where(and(eq(sentinelAgentChunks.runId, runId), eq(sentinelAgentChunks.organizationId, organizationId), gte(sentinelAgentChunks.seq, from), lt(sentinelAgentChunks.seq, from + CHUNK_PAGE)));
        for (const row of page) {
          seqs.push(row.seq);
          const chunk = row.payload as AdChunk;
          for (const user of chunk.users) users.set(user.objectGuid, user);
          for (const group of chunk.groups) groups.set(group.objectGuid, group);
        }
      }
      const now = new Date();
      const allChunks = seqs.length === completion.totals.chunks && seqs.every((seq) => seq < completion.totals.chunks);
      const usersComplete = completion.complete.users && allChunks && users.size === completion.totals.users;
      // Defence in depth: a group listing members the agent could not read is never complete, whatever the agent claims (FUN-01).
      const unreadableMembers = [...groups.values()].some((g) => g.unresolvedMembers > 0);
      const groupsComplete = completion.complete.groups && allChunks && groups.size === completion.totals.groups && !unreadableMembers;
      const coverage: Coverage = {
        adUsers: { status: users.size === 0 ? 'ERROR' : usersComplete ? 'COMPLETE' : 'PARTIAL', count: users.size, errorCode: users.size === 0 ? 'NO_USERS_RECEIVED' : null, collectedAt: now.toISOString() },
        adGroups: { status: groups.size === 0 ? 'ERROR' : groupsComplete ? 'COMPLETE' : 'PARTIAL', count: groups.size, errorCode: groups.size === 0 ? 'NO_GROUPS_RECEIVED' : null, collectedAt: now.toISOString() },
      };
      // A connection observes one domain. An agent pointed elsewhere must not mix two directories into it.
      // FUN-15: the domain SID tells two forests of the same name apart (two `corp.local` are common): when both are known, they must match too.
      const knownSid = (connection.posture as { domain?: { sid?: string | null } }).domain?.sid ?? null;
      const otherDomain = (connection.domainName && connection.domainName !== completion.domain.dnsName) || (knownSid && completion.domain.sid && knownSid !== completion.domain.sid);
      if (otherDomain) {
        await this.finish(organizationId, runId, connection.id, 'FAILED', 'DOMAIN_MISMATCH', {});
        await this.db.delete(sentinelAgentChunks).where(and(eq(sentinelAgentChunks.runId, runId), eq(sentinelAgentChunks.organizationId, organizationId)));
        return;
      }
      await this.setStage(organizationId, runId, 'STORING');
      const counts = await this.storeAdSnapshot(organizationId, connection, [...users.values()], [...groups.values()], completion, coverage, now);
      const outcome = runOutcome(coverage, 'adUsers');
      await this.finish(organizationId, runId, connection.id, outcome, outcome === 'FAILED' ? 'NO_USERS_RECEIVED' : null, counts, coverage);
      await this.db.delete(sentinelAgentChunks).where(and(eq(sentinelAgentChunks.runId, runId), eq(sentinelAgentChunks.organizationId, organizationId)));
    } catch (error) {
      this.logger.error(`sentinel agent run failed (org=${organizationId}, run=${runId}): ${(error as Error).name}`);
      await this.finish(organizationId, runId, run.connectionId, 'FAILED', error instanceof ConnectionGoneError ? 'CONNECTION_REVOKED' : 'INGESTION_FAILED', {});
    }
  }

  /** The agent says something failed on its side. Nothing already known changes, and every control depending on it says "collection error". */
  async failAgentRun(organizationId: string, runId: string, connectionId: string, errorCode: string) {
    await this.finish(organizationId, runId, connectionId, 'FAILED', errorCode, {});
    await this.db.delete(sentinelAgentChunks).where(and(eq(sentinelAgentChunks.runId, runId), eq(sentinelAgentChunks.organizationId, organizationId)));
  }

  private async storeAdSnapshot(organizationId: string, connection: typeof sentinelConnections.$inferSelect, users: AdUserPayload[], groups: AdGroupPayload[], completion: AdCompletion, coverage: Coverage, now: Date) {
    const counts = { users: users.length, groups: groups.length, privileges: 0, markedMissing: 0, foreignMembers: groups.reduce((sum, g) => sum + g.foreignMembers, 0), forestComplete: false };
    await this.db.transaction(async (tx) => {
      // FUN-12: the connection may have been disconnected while this collection ran. Locked and re-read here: nothing is stored into a revoked connection.
      const [live] = await tx.select({ status: sentinelConnections.status }).from(sentinelConnections).where(and(eq(sentinelConnections.id, connection.id), eq(sentinelConnections.organizationId, organizationId))).for('update');
      if (live?.status !== 'ACTIVE') throw new ConnectionGoneError();
      const known = await tx.select({ id: sentinelIdentities.id, sourceObjectId: sentinelIdentities.sourceObjectId, missingSince: sentinelIdentities.missingSince }).from(sentinelIdentities).where(and(eq(sentinelIdentities.organizationId, organizationId), eq(sentinelIdentities.connectionId, connection.id)));
      const identityIds = new Map<string, string>(known.map((row) => [row.sourceObjectId, row.id]));
      const protectedUsers = protectedUsersMembers(groups);
      const values = users.map((user) => ({
        organizationId, connectionId: connection.id, source: 'AD', sourceObjectId: user.objectGuid, kind: user.objectClass === 'user' ? 'USER' : 'SERVICE_ACCOUNT',
        // FUN-06: an expired account cannot sign in: it is not counted as enabled (no inactivity finding on it, no false "active").
        displayName: user.displayName, principalName: user.userPrincipalName, accountName: user.samAccountName, enabled: effectivelyEnabled(user, now), sid: user.sid, immutableId: null, syncedFromOnPrem: null, onPremDomain: completion.domain.dnsName,
        createdAtSource: user.whenCreated ? new Date(user.whenCreated) : null, lastActivityAt: user.lastLogonTimestamp ? new Date(user.lastLogonTimestamp) : null, lastActivitySource: user.lastLogonTimestamp ? 'AD_LAST_LOGON_TIMESTAMP' : null, activityObservedAt: now,
        // Nothing in AD can answer this; a stored value would only invite a wrong reading.
        mfaStatus: 'NOT_VERIFIABLE', mfaCapable: null, mfaMethods: null, mfaObservedAt: null,
        signals: adSignals(user, protectedUsers), serviceAccount: serviceAccountCertainty(user), lastSeenAt: now, missingSince: null,
      }));
      const set = { kind: sqlExcluded('kind'), displayName: sqlExcluded('display_name'), principalName: sqlExcluded('principal_name'), accountName: sqlExcluded('account_name'), enabled: sqlExcluded('enabled'), sid: sqlExcluded('sid'), onPremDomain: sqlExcluded('on_prem_domain'), createdAtSource: sqlExcluded('created_at_source'), lastActivityAt: sqlExcluded('last_activity_at'), lastActivitySource: sqlExcluded('last_activity_source'), activityObservedAt: sqlExcluded('activity_observed_at'), signals: sqlExcluded('signals'), serviceAccount: sqlExcluded('service_account'), lastSeenAt: sqlExcluded('last_seen_at'), missingSince: sqlExcluded('missing_since') };
      for (const batch of chunks(values)) {
        const rows = await tx.insert(sentinelIdentities).values(batch).onConflictDoUpdate({ target: [sentinelIdentities.organizationId, sentinelIdentities.connectionId, sentinelIdentities.sourceObjectId], set }).returning({ id: sentinelIdentities.id, sourceObjectId: sentinelIdentities.sourceObjectId });
        for (const row of rows) identityIds.set(row.sourceObjectId, row.id);
      }
      if (coverage.adUsers?.status === 'COMPLETE') {
        const seen = new Set(users.map((u) => u.objectGuid));
        const gone = known.filter((row) => !row.missingSince && !seen.has(row.sourceObjectId)).map((row) => row.id);
        for (const batch of chunks(gone)) await tx.update(sentinelIdentities).set({ missingSince: now }).where(and(eq(sentinelIdentities.organizationId, organizationId), inArray(sentinelIdentities.id, batch)));
        counts.markedMissing = gone.length;
      }
      const resolved = resolveAdPrivileges(users, groups);
      // FUN-14: a membership that only changes path (direct ↔ nested ↔ primary group) is not new. The first sighting of the privilege itself, whatever the
      // path, is carried over to the new row, so AD_PRIV_NEW_MEMBER never flags a reorganisation as an arrival.
      const firstSeen = new Map<string, Date>();
      for (const row of await tx.select({ identityId: sentinelPrivileges.identityId, privilegeKey: sentinelPrivileges.privilegeKey, firstSeenAt: sentinelPrivileges.firstSeenAt }).from(sentinelPrivileges).where(and(eq(sentinelPrivileges.organizationId, organizationId), eq(sentinelPrivileges.connectionId, connection.id)))) {
        const key = `${row.identityId}|${row.privilegeKey}`;
        const known = firstSeen.get(key);
        if (!known || row.firstSeenAt < known) firstSeen.set(key, row.firstSeenAt);
      }
      const privilegeValues = resolved.flatMap((p) => {
        const identityId = identityIds.get(p.userGuid);
        return identityId ? [{ organizationId, connectionId: connection.id, identityId, privilegeType: 'AD_GROUP', privilegeKey: p.key, name: p.name, tier: p.tier, assignment: p.assignment, via: p.via, scope: completion.domain.dnsName, firstSeenAt: firstSeen.get(`${identityId}|${p.key}`) ?? now, lastSeenAt: now }] : [];
      });
      counts.privileges = privilegeValues.length;
      await this.upsertPrivileges(tx, privilegeValues);
      if (coverage.adGroups?.status === 'COMPLETE' && coverage.adUsers?.status === 'COMPLETE') await tx.delete(sentinelPrivileges).where(and(eq(sentinelPrivileges.organizationId, organizationId), eq(sentinelPrivileges.connectionId, connection.id), lt(sentinelPrivileges.lastSeenAt, now)));

      const baseline = !connection.baselineAt && coverage.adUsers?.status === 'COMPLETE' && coverage.adGroups?.status === 'COMPLETE';
      await tx.update(sentinelConnections).set({
        domainName: completion.domain.dnsName,
        label: connection.domainName ? connection.label : completion.domain.dnsName,
        coverage: mergeCoverage(connection.coverage as Coverage, coverage),
        // What the scope really was: one domain, whatever the forest holds. Shown as is.
        posture: { domain: completion.domain, foreignMembers: counts.foreignMembers, forestComplete: false, memberGaps: sensitiveGroupGaps(groups) },
        ...(baseline ? { baselineAt: now } : {}),
        updatedAt: now,
      }).where(and(eq(sentinelConnections.id, connection.id), eq(sentinelConnections.organizationId, organizationId)));
    });
    return counts;
  }

  /** Connections due for their daily collection. Cross-organisation by nature, returns only identifiers. */
  async dueConnections(now = new Date()) {
    const cutoff = new Date(now.getTime() - 20 * 3_600_000);
    return this.db.select({ id: sentinelConnections.id, organizationId: sentinelConnections.organizationId }).from(sentinelConnections).where(and(eq(sentinelConnections.kind, 'ENTRA'), eq(sentinelConnections.status, 'ACTIVE'), eq(sentinelConnections.autoSyncEnabled, true), or(isNull(sentinelConnections.lastRunAt), lt(sentinelConnections.lastRunAt, cutoff))));
  }

  async organizationsWithConnections() {
    // Only organisations that operate: a suspended or archived client's directory is not queried.
    const rows = await this.db.selectDistinct({ organizationId: sentinelConnections.organizationId }).from(sentinelConnections).where(sql`${sentinelConnections.organizationId} in (select id from organizations where is_active)`);
    return rows.map((row) => row.organizationId);
  }
}

function sqlExcluded(column: string) {
  return sql.raw(`excluded.${column}`);
}
