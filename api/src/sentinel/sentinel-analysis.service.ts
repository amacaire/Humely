import { Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, inArray, lt, notInArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { sentinelConnections, sentinelControlResults, sentinelCorrelations, sentinelFindingEvents, sentinelFindings, sentinelIdentities, sentinelMetricSnapshots, sentinelPrivileges, sentinelRecommendationEvents, sentinelSettings, sentinelSyncRuns } from '../db/schema';
import { correlate } from './engine/correlation';
import { evaluate } from './engine/evaluate';
import { reconcile, type ExistingFinding } from './engine/lifecycle';
import { computeMetrics } from './engine/metrics';
import type { AdSignals, AnalysisInput, ConnectionState, Correlation, Coverage, EntraPosture, FindingDraft, Identity, IdentityKind, MfaStatus, Privilege, Severity, Source } from './engine/types';

export const DEFAULT_SETTINGS = { inactivityDays: 90, staleAfterHours: 72, retentionDays: 365 };
const BATCH = 500;

function chunks<T>(items: T[], size = BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Runs the pure engine on one organisation's data and stores what follows. Always whole-organisation, so a rule can look across sources, and under an advisory lock: two connections finishing together
 * analyse one after the other. Nothing it reads or writes can leave the organisation it was given.
 */
@Injectable()
export class SentinelAnalysisService {
  private readonly logger = new Logger(SentinelAnalysisService.name);

  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.client;
  }

  async settings(organizationId: string) {
    const [row] = await this.db.select().from(sentinelSettings).where(eq(sentinelSettings.organizationId, organizationId));
    return row ?? { organizationId, ...DEFAULT_SETTINGS, updatedAt: null };
  }

  async analyse(organizationId: string, now = new Date()): Promise<void> {
    const settings = await this.settings(organizationId);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`sentinel:${organizationId}`}))`);

      const connectionRows = await tx.select().from(sentinelConnections).where(eq(sentinelConnections.organizationId, organizationId));
      const connections: ConnectionState[] = connectionRows.map((c) => ({ id: c.id, kind: c.kind as ConnectionState['kind'], label: c.label, status: c.status, coverage: c.coverage as Coverage, posture: c.posture as EntraPosture, domainName: c.domainName, lastSuccessAt: c.lastSuccessAt, baselineAt: c.baselineAt }));
      const activeIds = new Set(connections.filter((c) => c.status === 'ACTIVE').map((c) => c.id));

      const identityRows = await tx.select().from(sentinelIdentities).where(eq(sentinelIdentities.organizationId, organizationId));
      const identities: Identity[] = identityRows.map((row) => ({
        id: row.id, connectionId: row.connectionId, source: row.source as Source, sourceObjectId: row.sourceObjectId, kind: row.kind as IdentityKind,
        displayName: row.displayName, principalName: row.principalName, accountName: row.accountName, enabled: row.enabled, sid: row.sid, immutableId: row.immutableId,
        syncedFromOnPrem: row.syncedFromOnPrem, onPremDomain: row.onPremDomain, createdAtSource: row.createdAtSource, lastActivityAt: row.lastActivityAt, lastActivitySource: row.lastActivitySource, activityObservedAt: row.activityObservedAt,
        mfaStatus: row.mfaStatus as MfaStatus, mfaCapable: row.mfaCapable, mfaMethods: (row.mfaMethods as string[] | null) ?? null, signals: row.signals as AdSignals, serviceAccount: row.serviceAccount as Identity['serviceAccount'], missingSince: row.missingSince,
      }));
      const privilegeRows = await tx.select().from(sentinelPrivileges).where(eq(sentinelPrivileges.organizationId, organizationId));
      const privileges: Privilege[] = privilegeRows.map((p) => ({ connectionId: p.connectionId, identityId: p.identityId, privilegeType: p.privilegeType as Privilege['privilegeType'], privilegeKey: p.privilegeKey, name: p.name, tier: p.tier, assignment: p.assignment as Privilege['assignment'], via: p.via as string[], firstSeenAt: p.firstSeenAt }));

      // Correlation first: the rules read its result. Decisions by an administrator are read back and survive.
      const scopeIdentities = identities.filter((i) => activeIds.has(i.connectionId));
      const decisionRows = await tx.select().from(sentinelCorrelations).where(and(eq(sentinelCorrelations.organizationId, organizationId), sql`${sentinelCorrelations.adminDecision} is not null`));
      const collectedDomains = connections.filter((c) => c.status === 'ACTIVE' && c.kind === 'AD' && c.domainName && c.coverage.adUsers).map((c) => c.domainName as string);
      const correlation = correlate(scopeIdentities.filter((i) => i.source === 'ENTRA'), scopeIdentities.filter((i) => i.source === 'AD'), collectedDomains, decisionRows.map((d) => ({ cloudIdentityId: d.cloudIdentityId, localIdentityId: d.localIdentityId, adminDecision: d.adminDecision as 'CONFIRMED' | 'REJECTED' })));
      await this.storeCorrelations(tx, organizationId, correlation.pairs, now);

      const input: AnalysisInput & { uncorrelatedCloud: string[] } = { now, thresholds: { inactivityDays: settings.inactivityDays, staleAfterHours: settings.staleAfterHours }, connections, identities, privileges, correlations: correlation.pairs, uncorrelatedCloud: correlation.uncorrelatedCloud };
      const { controls, findings } = evaluate(input);

      const existingRows = await tx.select().from(sentinelFindings).where(eq(sentinelFindings.organizationId, organizationId));
      const existing: ExistingFinding[] = existingRows.map((f) => ({ id: f.id, fingerprint: f.fingerprint, ruleId: f.ruleId, connectionId: f.connectionId, identityId: f.identityId, state: f.state as ExistingFinding['state'], severity: f.severity, reopenCount: f.reopenCount }));
      const result = reconcile(existing, controls, findings);

      const detected: string[] = [];
      for (const batch of chunks(result.inserts)) {
        const inserted = await tx.insert(sentinelFindings).values(batch.map((draft) => this.findingValues(organizationId, draft, now))).returning({ id: sentinelFindings.id });
        detected.push(...inserted.map((row) => row.id));
      }
      // PERF-01: thousands of findings just written in this transaction leave the table's statistics stale, and the foreign-key check of each event then
      // scans the whole table (measured: 2 ms per event at 20 000 findings). Refreshing them first lets that check use the index.
      if (detected.length >= 1000) await tx.execute(sql`analyze sentinel_findings`);
      for (const batch of chunks(detected)) await tx.insert(sentinelFindingEvents).values(batch.map((findingId) => ({ organizationId, findingId, event: 'DETECTED', at: now })));
      // PERF-01: one statement per batch of 500, not one per finding. A tenant with tens of thousands of open findings used to cost as many round trips,
      // inside the transaction and under the organisation's lock. Same values as before, row for row.
      const at = now.toISOString();
      for (const batch of chunks(result.observed)) {
        const rows = batch.map(({ existing: finding, draft, state, event }) => sql`(${finding.id}::uuid, ${state}, ${draft.severity}, ${draft.ruleVersion}::int, ${JSON.stringify(draft.evidence)}::jsonb, ${draft.subjectScope}, ${draft.subjectLabel.slice(0, 320)}, ${draft.duplicateOfFingerprint}::varchar, ${draft.collectedAt ? draft.collectedAt.toISOString() : null}::timestamp, ${event === 'REOPENED' ? finding.reopenCount + 1 : finding.reopenCount}::int)`);
        await tx.execute(sql`update sentinel_findings f set state = v.state, severity = v.severity, rule_version = v.rule_version, evidence = v.evidence, subject_scope = v.subject_scope, subject_label = v.subject_label,
          duplicate_of_fingerprint = v.duplicate_of_fingerprint, collected_at = v.collected_at, last_observed_at = ${at}::timestamp, resolved_at = null, reopen_count = v.reopen_count, updated_at = ${at}::timestamp
          from (values ${sql.join(rows, sql`, `)}) as v(id, state, severity, rule_version, evidence, subject_scope, subject_label, duplicate_of_fingerprint, collected_at, reopen_count)
          where f.id = v.id and f.organization_id = ${organizationId}::uuid`);
        const events = batch.filter((o) => o.event).map(({ existing: finding, event }) => ({ organizationId, findingId: finding.id, event: event as string, at: now }));
        if (events.length > 0) await tx.insert(sentinelFindingEvents).values(events);
      }
      for (const batch of chunks(result.changed)) {
        const rows = batch.map(({ existing: finding, state }) => sql`(${finding.id}::uuid, ${state})`);
        await tx.execute(sql`update sentinel_findings f set state = v.state, resolved_at = case when v.state = 'RESOLVED' then ${at}::timestamp else null end, updated_at = ${at}::timestamp
          from (values ${sql.join(rows, sql`, `)}) as v(id, state) where f.id = v.id and f.organization_id = ${organizationId}::uuid`);
        await tx.insert(sentinelFindingEvents).values(batch.map(({ existing: finding, event }) => ({ organizationId, findingId: finding.id, event, at: now })));
      }

      await tx.delete(sentinelControlResults).where(eq(sentinelControlResults.organizationId, organizationId));
      for (const batch of chunks(controls)) {
        await tx.insert(sentinelControlResults).values(batch.map((c) => ({ organizationId, ruleId: c.ruleId, ruleVersion: c.ruleVersion, scopeKey: c.scopeKey, status: c.status, affected: c.affected, undetermined: c.undetermined, detail: c.detail, evaluatedAt: now })));
      }

      const live = await tx.select({ severity: sentinelFindings.severity, identityId: sentinelFindings.identityId, ruleId: sentinelFindings.ruleId, duplicateOfFingerprint: sentinelFindings.duplicateOfFingerprint, state: sentinelFindings.state, exceptionUntil: sentinelFindings.exceptionUntil }).from(sentinelFindings).where(and(eq(sentinelFindings.organizationId, organizationId), inArray(sentinelFindings.state, ['OPEN', 'NOT_VERIFIABLE'])));
      // P2-9: an exception counts only while it runs; once past its date, the finding counts again by itself.
      const metrics = computeMetrics(input, controls, live.map(({ exceptionUntil, ...f }) => ({ ...f, severity: f.severity as Severity, excepted: Boolean(exceptionUntil && exceptionUntil.getTime() > now.getTime()) })));
      await tx.insert(sentinelMetricSnapshots).values({ organizationId, metrics, takenAt: now });
    });
  }

  private findingValues(organizationId: string, draft: FindingDraft, now: Date) {
    return {
      organizationId, fingerprint: draft.fingerprint, ruleId: draft.ruleId, ruleVersion: draft.ruleVersion, connectionId: draft.connectionId, identityId: draft.identityId,
      subjectScope: draft.subjectScope, subjectLabel: draft.subjectLabel.slice(0, 320), severity: draft.severity, state: 'OPEN', evidence: draft.evidence, duplicateOfFingerprint: draft.duplicateOfFingerprint,
      collectedAt: draft.collectedAt, firstDetectedAt: now, lastObservedAt: now,
    };
  }

  private async storeCorrelations(tx: Parameters<Parameters<DatabaseService['client']['transaction']>[0]>[0], organizationId: string, pairs: Correlation[], now: Date) {
    const stored = await tx.select({ id: sentinelCorrelations.id, cloudIdentityId: sentinelCorrelations.cloudIdentityId, localIdentityId: sentinelCorrelations.localIdentityId, adminDecision: sentinelCorrelations.adminDecision }).from(sentinelCorrelations).where(eq(sentinelCorrelations.organizationId, organizationId));
    const key = (cloud: string, local: string) => `${cloud}|${local}`;
    const wanted = new Set(pairs.map((p) => key(p.cloudIdentityId, p.localIdentityId)));
    const gone = stored.filter((row) => !row.adminDecision && !wanted.has(key(row.cloudIdentityId, row.localIdentityId))).map((row) => row.id);
    for (const batch of chunks(gone)) await tx.delete(sentinelCorrelations).where(and(eq(sentinelCorrelations.organizationId, organizationId), inArray(sentinelCorrelations.id, batch)));
    for (const batch of chunks(pairs)) {
      await tx.insert(sentinelCorrelations).values(batch.map((p) => ({ organizationId, cloudIdentityId: p.cloudIdentityId, localIdentityId: p.localIdentityId, status: p.status, method: p.method, confidence: p.confidence, evidence: p.evidence, updatedAt: now })))
        .onConflictDoUpdate({ target: [sentinelCorrelations.organizationId, sentinelCorrelations.cloudIdentityId, sentinelCorrelations.localIdentityId], set: { status: sql`excluded.status`, method: sql`excluded.method`, confidence: sql`excluded.confidence`, evidence: sql`excluded.evidence`, updatedAt: now } });
    }
  }

  /** Applies the retention set by the organisation. Open findings and current data are never touched. */
  async purgeExpired(organizationId: string, now = new Date()) {
    const { retentionDays } = await this.settings(organizationId);
    const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
    const historyCutoff = new Date(now.getTime() - 2 * retentionDays * 86_400_000);
    await this.db.delete(sentinelFindings).where(and(eq(sentinelFindings.organizationId, organizationId), eq(sentinelFindings.state, 'RESOLVED'), lt(sentinelFindings.resolvedAt, cutoff)));
    await this.db.delete(sentinelIdentities).where(and(eq(sentinelIdentities.organizationId, organizationId), lt(sentinelIdentities.missingSince, cutoff)));
    await this.db.delete(sentinelMetricSnapshots).where(and(eq(sentinelMetricSnapshots.organizationId, organizationId), lt(sentinelMetricSnapshots.takenAt, historyCutoff)));
    // SEC-06. Uploaded inventories never outlive their collection: whatever a crash or an older version left behind (run no longer open, or upload older
    // than a day) is erased. Run history follows the retention; event histories the double, like the indicators.
    const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
    await this.db.execute(sql`delete from sentinel_agent_chunks c where c.organization_id = ${organizationId} and (c.created_at < ${dayAgo} or not exists (select 1 from sentinel_sync_runs r where r.id = c.run_id and r.organization_id = c.organization_id and r.status in ('QUEUED', 'RUNNING')))`);
    await this.db.delete(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.organizationId, organizationId), notInArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING']), lt(sentinelSyncRuns.createdAt, cutoff)));
    await this.db.delete(sentinelFindingEvents).where(and(eq(sentinelFindingEvents.organizationId, organizationId), lt(sentinelFindingEvents.at, historyCutoff)));
    await this.db.delete(sentinelRecommendationEvents).where(and(eq(sentinelRecommendationEvents.organizationId, organizationId), lt(sentinelRecommendationEvents.at, historyCutoff)));
    this.logger.debug(`retention applied (org=${organizationId})`);
  }

  async latestMetrics(organizationId: string) {
    const [row] = await this.db.select().from(sentinelMetricSnapshots).where(eq(sentinelMetricSnapshots.organizationId, organizationId)).orderBy(desc(sentinelMetricSnapshots.takenAt)).limit(1);
    return row ?? null;
  }

  /** Thins the history: within a day only the last snapshot matters to a trend, so a busy day does not grow it. */
  async thinSnapshots(organizationId: string, now = new Date()) {
    const dayAgo = new Date(now.getTime() - 86_400_000);
    const keep = await this.db.execute<{ id: string }>(sql`select distinct on (date_trunc('day', taken_at)) id from sentinel_metric_snapshots where organization_id = ${organizationId} and taken_at < ${dayAgo.toISOString()} order by date_trunc('day', taken_at), taken_at desc`);
    const ids = [...keep].map((row) => row.id);
    if (ids.length === 0) return;
    await this.db.delete(sentinelMetricSnapshots).where(and(eq(sentinelMetricSnapshots.organizationId, organizationId), lt(sentinelMetricSnapshots.takenAt, dayAgo), notInArray(sentinelMetricSnapshots.id, ids)));
  }
}
