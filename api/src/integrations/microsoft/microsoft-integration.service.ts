import { erasedDirectoryPeople } from '../directory/erased-people';
import { isSeatLimitError } from '../../commercial/seats';
import { Injectable, Logger } from '@nestjs/common';
import { CacheService } from '../../common/cache.service';
import { leaderboardCachePrefix } from '../../gamification/gamification.service';
import { and, count, eq, inArray, isNull, lt, ne, or } from 'drizzle-orm';
import { AuditService } from '../../audit/audit.service';
import { loadEffectivePermissions } from '../../auth/permissions.guard';
import { DatabaseService } from '../../db/database.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { groupKeys } from '../../notifications/notification-rules';
import { GroupsService } from '../../groups/groups.service';
import { EmployeeHistoryService } from '../../employees/history/employee-history.service';
import { diffFields } from '../../employees/history/employee-history-rules';
import { employees, microsoftConnections, microsoftSyncJobs, oauthStates } from '../../db/schema';
import { MicrosoftGraphClient } from './microsoft-graph.client';
import { MicrosoftIntegrationError } from './microsoft-errors';
import { AUTH_SECRET } from '../../common/auth-secret';
import { proveTenantAdmin } from './microsoft-admin-proof';
import { adminConsentUrl, hashOAuthState, isAllowedGraphNextLink, isTenantId, newOAuthState } from './microsoft-oauth';
import { adminSignInUrl, oidcFlowSecrets } from './microsoft-oidc';
import { microsoftConfig, microsoftOperatorSetup, type MicrosoftConfig } from './microsoft.config';
import { type DirectoryPerson, toDirectoryPerson } from './microsoft-user.mapper';
import { isAutoSyncInterval, nextAutoSyncAt, planDepartures, statusAfterSync } from './microsoft-sync-rules';

const STATE_TTL_MS = 10 * 60_000;
/** A run that never reported back (worker crash) releases the lock after this delay. */
const STALE_SYNC_MS = 30 * 60_000;
const PICKER_PAGE = 50;
export const MAX_IMPORT_SELECTION = 500;
/** The admin consent. */
const PROVIDER = 'MICROSOFT_ENTRA';
/** The sign-in that proves the person administers the tenant (SEC-11). */
const PROOF_PROVIDER = 'MICROSOFT_ENTRA_PROOF';
/** Screens the consent can return to. Anything else falls back to the integrations page. */
export const RETURN_TARGETS = ['/settings/organization/integrations', '/dashboard?quickstart=1', '/employees?quickstart=1', '/employees?directory=1'] as const;
const DEFAULT_RETURN = RETURN_TARGETS[0];
const UNIQUE_VIOLATION = '23505';
/** Anonymised people (GDPR erasure) carry this address and are never brought back. */
const ERASED_DOMAIN = '@deleted.invalid';
const isErased = (row: { email: string }) => row.email.endsWith(ERASED_DOMAIN);

export type JobKind = 'SYNC' | 'IMPORT';
/** `held`: people missing from the directory that were NOT deactivated because the disappearance looked abnormal (planDepartures). */
export type SyncCounts = { fetched: number; created: number; updated: number; linked: number; deactivated: number; skipped: number; missing: number; errors: number; held: number };
export const emptyCounts = (): SyncCounts => ({ fetched: 0, created: 0, updated: 0, linked: 0, deactivated: 0, skipped: 0, missing: 0, errors: 0, held: 0 });

export type PickerStatus = 'NEW' | 'ALREADY_IN_HUMELY' | 'REMOVED_IN_HUMELY' | 'ERASED' | 'SAME_EMAIL_EXISTS' | 'DISABLED' | 'NO_EMAIL';
type Actor = { userId: string; email: string };
/** A job may also be started by the scheduler, which is nobody: no user id. */
type JobActor = { userId: string | null; email: string };
export const AUTO_SYNC_ACTOR: JobActor = { userId: null, email: 'microsoft-auto-sync' };

const encodeCursor = (nextLink: string) => Buffer.from(nextLink, 'utf8').toString('base64url');
function decodeCursor(cursor: string): string {
  const nextLink = Buffer.from(cursor, 'base64url').toString('utf8');
  if (!isAllowedGraphNextLink(nextLink)) throw new MicrosoftIntegrationError('INVALID_CURSOR', 400);
  return nextLink;
}

/**
 * Microsoft Entra directories of one organisation. Several directories are allowed; each import creates exactly the people the
 * administrator selected, and synchronisation only refreshes people already linked to Humely. Every method receives the
 * organisation from the authenticated context (or the single-use OAuth state), never from the request body.
 */
@Injectable()
export class MicrosoftIntegrationService {
  private readonly logger = new Logger(MicrosoftIntegrationService.name);
  private graphClient: MicrosoftGraphClient | null = null;

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly groups: GroupsService,
    private readonly history: EmployeeHistoryService,
    private readonly cache: CacheService,
  ) {}

  /** What the directory changed on a person, for their history (only the fields that really changed). */
  private directoryDiff(row: Partial<typeof employees.$inferSelect>, next: ReturnType<MicrosoftIntegrationService['directoryFields']>) {
    return diffFields(row, { email: next.email, firstName: next.firstName, lastName: next.lastName, status: next.status, department: next.department, jobTitle: next.jobTitle, company: next.company });
  }

  private get db() {
    return this.database.client;
  }

  private requireConfig(): MicrosoftConfig {
    const config = microsoftConfig();
    if (!config) throw new MicrosoftIntegrationError('NOT_CONFIGURED', 503);
    return config;
  }

  private graph(): MicrosoftGraphClient {
    if (!this.graphClient) this.graphClient = new MicrosoftGraphClient(this.requireConfig(), undefined, undefined, undefined, (message) => this.logger.warn(message));
    return this.graphClient;
  }

  private async activeConnections(organizationId: string) {
    return this.db
      .select()
      .from(microsoftConnections)
      .where(and(eq(microsoftConnections.organizationId, organizationId), eq(microsoftConnections.status, 'ACTIVE')));
  }

  private async activeConnection(organizationId: string, connectionId: string) {
    const [connection] = await this.db
      .select()
      .from(microsoftConnections)
      .where(and(eq(microsoftConnections.id, connectionId), eq(microsoftConnections.organizationId, organizationId), eq(microsoftConnections.status, 'ACTIVE')));
    if (!connection) throw new MicrosoftIntegrationError('CONNECTION_NOT_FOUND', 404);
    return connection;
  }

  async status(organizationId: string, options: { operator?: boolean } = {}) {
    const connections = await this.activeConnections(organizationId);
    const rows = await Promise.all(connections.map(async (connection) => {
      const [{ total }] = await this.db
        .select({ total: count() })
        .from(employees)
        .where(and(eq(employees.organizationId, organizationId), eq(employees.externalProvider, PROVIDER), eq(employees.externalTenantId, connection.tenantId), isNull(employees.deletedAt)));
      return {
        id: connection.id,
        tenantId: connection.tenantId,
        tenantName: connection.tenantName,
        syncStatus: connection.syncStatus,
        connectedAt: connection.connectedAt,
        lastSyncAt: connection.lastSyncAt,
        lastSyncStatus: connection.lastSyncStatus,
        lastSyncErrorCode: connection.lastSyncErrorCode,
        autoSyncEnabled: connection.autoSyncEnabled,
        autoSyncIntervalHours: connection.autoSyncIntervalHours,
        nextAutoSyncAt: nextAutoSyncAt(connection),
        importedCount: Number(total),
      };
    }));
    return { configured: microsoftConfig() !== null, connections: rows, ...(options.operator ? { setup: microsoftOperatorSetup() } : {}) };
  }

  /** Step 1: a single-use, expiring state bound to this organisation, this admin and the tenant typed. */
  async beginConnect(organizationId: string, actor: Actor, tenantId: string, returnTo?: string): Promise<{ authorizationUrl: string }> {
    const config = this.requireConfig();
    if (!isTenantId(tenantId)) throw new MicrosoftIntegrationError('INVALID_TENANT', 400);
    const target = (RETURN_TARGETS as readonly string[]).includes(returnTo ?? '') ? returnTo! : DEFAULT_RETURN;
    const existing = await this.activeConnections(organizationId);
    if (existing.some((connection) => connection.tenantId === tenantId)) throw new MicrosoftIntegrationError('ALREADY_CONNECTED', 409);
    const state = newOAuthState();
    await this.db.insert(oauthStates).values({
      tokenHash: hashOAuthState(state),
      organizationId,
      actorUserId: actor.userId,
      provider: PROVIDER,
      expectedTenantId: tenantId,
      returnTo: target,
      expiresAt: new Date(Date.now() + STATE_TTL_MS),
    });
    await this.db.delete(oauthStates).where(and(eq(oauthStates.organizationId, organizationId), lt(oauthStates.expiresAt, new Date())));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'MICROSOFT_CONNECTION_STARTED', resourceType: 'organization', resourceId: organizationId, metadata: { tenantId } });
    return { authorizationUrl: adminConsentUrl(config, state, tenantId) };
  }

  /**
   * Every redirect from Microsoft (no session cookie): the single-use state alone identifies the attempt, and what it was issued for decides what happens,
   * never the URL's parameters. Consumed atomically, so a replayed callback cannot succeed twice; only this integration's states are accepted.
   *  - After the admin consent: nothing is trusted (its `tenant` and `admin_consent` come from the browser); the admin is sent to sign in to that tenant.
   *  - After that sign-in: the person must be proven an administrator of that very tenant (microsoft-admin-proof.ts) before anything is linked.
   */
  async completeConnect(query: { state?: string; tenant?: string; admin_consent?: string; error?: string; code?: string }): Promise<{ kind: 'SIGN_IN'; url: string; returnTo: string } | { kind: 'CONNECTED'; organizationId: string; returnTo: string }> {
    const config = this.requireConfig();
    if (!query.state) throw new MicrosoftIntegrationError('INVALID_STATE', 400);

    const [attempt] = await this.db
      .update(oauthStates)
      .set({ consumedAt: new Date() })
      .where(and(eq(oauthStates.tokenHash, hashOAuthState(query.state)), inArray(oauthStates.provider, [PROVIDER, PROOF_PROVIDER]), isNull(oauthStates.consumedAt)))
      .returning();
    if (!attempt) throw new MicrosoftIntegrationError('INVALID_STATE', 400);
    const returnTo = attempt.returnTo ?? DEFAULT_RETURN;
    try {
      if (attempt.provider === PROVIDER) return { kind: 'SIGN_IN', url: await this.afterConsent(attempt, query, config), returnTo };
      return { kind: 'CONNECTED', organizationId: await this.finishConnect(attempt, { ...query, state: query.state }, config), returnTo };
    } catch (error) {
      if (error instanceof MicrosoftIntegrationError) error.returnTo = returnTo;
      throw error;
    }
  }

  private async assertAttemptUsable(attempt: typeof oauthStates.$inferSelect): Promise<string> {
    if (attempt.expiresAt.getTime() < Date.now()) throw new MicrosoftIntegrationError('STATE_EXPIRED', 400);
    if (!isTenantId(attempt.expectedTenantId)) throw new MicrosoftIntegrationError('INVALID_TENANT', 400);
    // The right was checked when starting; it may have been withdrawn since.
    const permissions = await loadEffectivePermissions(this.database, attempt.actorUserId, attempt.organizationId);
    if (!permissions.includes('organization.settings.manage')) throw new MicrosoftIntegrationError('PERMISSION_DENIED', 403);
    return attempt.expectedTenantId;
  }

  private async afterConsent(attempt: typeof oauthStates.$inferSelect, query: { tenant?: string; admin_consent?: string; error?: string }, config: MicrosoftConfig): Promise<string> {
    const tenantId = await this.assertAttemptUsable(attempt);
    if (query.error || String(query.admin_consent).toLowerCase() !== 'true') throw new MicrosoftIntegrationError('CONSENT_DENIED', 400);
    if (query.tenant !== tenantId) throw new MicrosoftIntegrationError('INVALID_TENANT', 400);
    const state = newOAuthState();
    await this.db.insert(oauthStates).values({ tokenHash: hashOAuthState(state), organizationId: attempt.organizationId, actorUserId: attempt.actorUserId, provider: PROOF_PROVIDER, expectedTenantId: tenantId, returnTo: attempt.returnTo, expiresAt: new Date(Date.now() + STATE_TTL_MS) });
    return adminSignInUrl({ clientId: config.clientId, redirectUri: config.redirectUri, tenantId, state, secrets: oidcFlowSecrets(state, AUTH_SECRET) });
  }

  private async finishConnect(attempt: typeof oauthStates.$inferSelect, query: { state: string; error?: string; code?: string }, config: MicrosoftConfig): Promise<string> {
    const tenantId = await this.assertAttemptUsable(attempt);
    const proof = await proveTenantAdmin(this.graph(), { tenantId, clientId: config.clientId, redirectUri: config.redirectUri, state: query.state, code: query.code, error: query.error, key: AUTH_SECRET, nowSeconds: Math.floor(Date.now() / 1000) });
    if (!proof.ok) {
      this.logger.warn(`microsoft admin proof refused (org=${attempt.organizationId}, reason=${proof.reason})`);
      throw new MicrosoftIntegrationError(proof.code, proof.code === 'NOT_TENANT_ADMIN' || proof.code === 'ADMIN_PROOF_UNAVAILABLE' ? 403 : 400);
    }

    // Reading the tenant name proves the consent really exists for this tenant. Being linked elsewhere is said only now, to a proven administrator.
    const tenantName = await this.graph().organizationName(tenantId);
    await this.assertCanLink(attempt.organizationId, tenantId);

    const now = new Date();
    try {
      await this.db.insert(microsoftConnections).values({ organizationId: attempt.organizationId, tenantId, tenantName, status: 'ACTIVE', connectedBy: attempt.actorUserId, connectedAt: now, updatedAt: now });
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new MicrosoftIntegrationError('TENANT_ALREADY_LINKED', 409);
      throw error;
    }

    await this.audit.record({ organizationId: attempt.organizationId, actorEmail: 'microsoft-consent', action: 'MICROSOFT_CONNECTION_CREATED', resourceType: 'organization', resourceId: attempt.organizationId, metadata: { tenantId, provenAdminObjectId: proof.objectId } });
    return attempt.organizationId;
  }

  /** A tenant serves one organisation at a time; an organisation cannot connect the same tenant twice. */
  private async assertCanLink(organizationId: string, tenantId: string) {
    const [elsewhere] = await this.db
      .select({ id: microsoftConnections.id })
      .from(microsoftConnections)
      .where(and(eq(microsoftConnections.tenantId, tenantId), eq(microsoftConnections.status, 'ACTIVE'), ne(microsoftConnections.organizationId, organizationId)));
    if (elsewhere) throw new MicrosoftIntegrationError('TENANT_ALREADY_LINKED', 409);
    const [same] = await this.db
      .select({ id: microsoftConnections.id })
      .from(microsoftConnections)
      .where(and(eq(microsoftConnections.tenantId, tenantId), eq(microsoftConnections.status, 'ACTIVE'), eq(microsoftConnections.organizationId, organizationId)));
    if (same) throw new MicrosoftIntegrationError('ALREADY_CONNECTED', 409);
  }

  /**
   * Picker: one page of the directory at a time, so the browser never receives the whole tenant. Each person says what importing
   * would do. Search values are escaped before they become part of the OData filter.
   */
  async picker(organizationId: string, connectionId: string, options: { search?: string; cursor?: string }) {
    const connection = await this.activeConnection(organizationId, connectionId);
    const term = options.search?.trim().replace(/'/g, "''") ?? '';
    const filter = term
      ? ['displayName', 'givenName', 'surname', 'mail', 'userPrincipalName'].map((field) => `startswith(${field},'${term}')`).join(' or ')
      : undefined;
    const nextLink = options.cursor ? decodeCursor(options.cursor) : null;
    const page = await this.graph().userPage(connection.tenantId, { top: PICKER_PAGE, filter, nextLink });

    const people = page.value.map((user) => ({ raw: user, person: toDirectoryPerson(user) }));
    const externalIds = people.flatMap(({ person }) => (person ? [person.externalId] : []));
    const emails = people.flatMap(({ person }) => (person ? [person.email] : []));

    const linked = externalIds.length === 0 ? [] : await this.db
      .select({ externalId: employees.externalId, deletedAt: employees.deletedAt })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.externalProvider, PROVIDER), inArray(employees.externalId, externalIds)));
    const active = new Set(linked.filter((row) => !row.deletedAt).map((row) => row.externalId ?? ''));
    const removed = new Set(linked.filter((row) => row.deletedAt).map((row) => row.externalId ?? ''));

    const sameEmail = emails.length === 0 ? [] : await this.db
      .select({ email: employees.email, externalId: employees.externalId })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), inArray(employees.email, emails)));
    const emailTaken = new Set(sameEmail.filter((row) => !row.externalId).map((row) => row.email));
    // Erased at their request (opposition list): never offered as « new » again.
    const erased = await erasedDirectoryPeople(this.database, organizationId, PROVIDER, people.flatMap(({ person }) => (person ? [person] : [])));

    return {
      users: people.map(({ raw, person }) => {
        if (!person) return { externalId: raw.id ?? null, displayName: raw.displayName ?? null, firstName: null, lastName: null, email: null, jobTitle: raw.jobTitle ?? null, company: raw.companyName ?? null, department: raw.department ?? null, status: 'NO_EMAIL' as PickerStatus, importable: false };
        const status: PickerStatus =
          active.has(person.externalId) ? 'ALREADY_IN_HUMELY'
          : removed.has(person.externalId) ? 'REMOVED_IN_HUMELY'
          : erased.has(person.externalId) ? 'ERASED'
          : !person.active ? 'DISABLED'
          : emailTaken.has(person.email) ? 'SAME_EMAIL_EXISTS'
          : 'NEW';
        return {
          externalId: person.externalId,
          displayName: `${person.firstName} ${person.lastName}`.trim(),
          firstName: person.firstName,
          lastName: person.lastName,
          email: person.email,
          jobTitle: person.jobTitle,
          company: person.company,
          department: person.department,
          status,
          importable: status === 'NEW' || status === 'REMOVED_IN_HUMELY',
        };
      }),
      nextCursor: page.nextLink ? encodeCursor(page.nextLink) : null,
    };
  }

  /** Imports exactly the selected people. Takes the connection lock, like a sync. */
  async startImport(organizationId: string, connectionId: string, actor: Actor, externalIds: string[]): Promise<{ jobId: string }> {
    const selection = [...new Set(externalIds)];
    if (selection.length === 0) throw new MicrosoftIntegrationError('NO_SELECTION', 400);
    if (selection.length > MAX_IMPORT_SELECTION) throw new MicrosoftIntegrationError('TOO_MANY_SELECTED', 400);
    return this.startJob(organizationId, connectionId, actor, 'IMPORT', { externalIds: selection });
  }

  /** Refreshes the people already linked to Humely. It never creates anyone. */
  async startSync(organizationId: string, connectionId: string, actor: Actor): Promise<{ jobId: string }> {
    return this.startJob(organizationId, connectionId, actor, 'SYNC', {});
  }

  /** The scheduler's entry point (MicrosoftAutoSyncService): same job and same lock as the button, started by nobody. */
  async startAutomaticSync(organizationId: string, connectionId: string): Promise<{ jobId: string }> {
    return this.startJob(organizationId, connectionId, AUTO_SYNC_ACTOR, 'SYNC', { automatic: true });
  }

  /** Automatic sync of one directory: on/off and cadence. */
  async setAutoSync(organizationId: string, connectionId: string, actor: Actor, input: { enabled: boolean; intervalHours?: number }) {
    const connection = await this.activeConnection(organizationId, connectionId);
    if (input.intervalHours !== undefined && !isAutoSyncInterval(input.intervalHours)) throw new MicrosoftIntegrationError('INVALID_INTERVAL', 400);
    const intervalHours = input.intervalHours ?? connection.autoSyncIntervalHours;
    await this.db
      .update(microsoftConnections)
      .set({ autoSyncEnabled: input.enabled, autoSyncIntervalHours: intervalHours, updatedAt: new Date() })
      .where(and(eq(microsoftConnections.id, connection.id), eq(microsoftConnections.organizationId, organizationId)));
    await this.audit.record({
      organizationId, actorEmail: actor.email, action: 'MICROSOFT_AUTO_SYNC_CHANGED', resourceType: 'microsoft_connection', resourceId: connection.id,
      metadata: { from: { enabled: connection.autoSyncEnabled, intervalHours: connection.autoSyncIntervalHours }, to: { enabled: input.enabled, intervalHours } },
    });
    return { autoSyncEnabled: input.enabled, autoSyncIntervalHours: intervalHours, nextAutoSyncAt: nextAutoSyncAt({ autoSyncEnabled: input.enabled, autoSyncIntervalHours: intervalHours, lastSyncAt: connection.lastSyncAt }) };
  }

  private async startJob(organizationId: string, connectionId: string, actor: JobActor, kind: JobKind, payload: Record<string, unknown>): Promise<{ jobId: string }> {
    const connection = await this.activeConnection(organizationId, connectionId);
    const [locked] = await this.db
      .update(microsoftConnections)
      .set({ syncStatus: 'RUNNING', syncStartedAt: new Date(), updatedAt: new Date() })
      .where(and(
        eq(microsoftConnections.id, connection.id),
        or(ne(microsoftConnections.syncStatus, 'RUNNING'), lt(microsoftConnections.syncStartedAt, new Date(Date.now() - STALE_SYNC_MS))),
      ))
      .returning({ id: microsoftConnections.id });
    if (!locked) throw new MicrosoftIntegrationError('SYNC_IN_PROGRESS', 409);

    try {
      const [job] = await this.db
        .insert(microsoftSyncJobs)
        .values({ organizationId, connectionId: connection.id, kind, payload, status: 'QUEUED', counts: emptyCounts(), createdBy: actor.userId })
        .returning({ id: microsoftSyncJobs.id });
      await this.audit.record({ organizationId, actorEmail: actor.email, action: kind === 'IMPORT' ? 'MICROSOFT_USERS_IMPORT_STARTED' : 'MICROSOFT_SYNC_STARTED', resourceType: 'microsoft_sync_job', resourceId: job.id, metadata: { selected: (payload.externalIds as string[] | undefined)?.length ?? 0 } });
      return { jobId: job.id };
    } catch (error) {
      await this.releaseLock(connection.id);
      throw error;
    }
  }

  async syncJob(organizationId: string, jobId: string) {
    const [job] = await this.db
      .select()
      .from(microsoftSyncJobs)
      .where(and(eq(microsoftSyncJobs.id, jobId), eq(microsoftSyncJobs.organizationId, organizationId)));
    if (!job) throw new MicrosoftIntegrationError('CONNECTION_NOT_FOUND', 404);
    return { id: job.id, kind: job.kind, status: job.status, counts: job.counts, errorCode: job.errorCode, startedAt: job.startedAt, finishedAt: job.finishedAt };
  }

  /** Worker entry point. Always releases the lock. A job that already left QUEUED is ignored, so a retry is harmless. */
  async runJob(jobId: string): Promise<void> {
    const [job] = await this.db.select().from(microsoftSyncJobs).where(eq(microsoftSyncJobs.id, jobId));
    if (!job || job.status !== 'QUEUED') return;

    const [connection] = await this.db.select().from(microsoftConnections).where(eq(microsoftConnections.id, job.connectionId));
    await this.db.update(microsoftSyncJobs).set({ status: 'RUNNING', startedAt: new Date() }).where(eq(microsoftSyncJobs.id, jobId));

    const counts = emptyCounts();
    let outcome: 'COMPLETED' | 'FAILED' = 'COMPLETED';
    let errorCode: string | null = null;
    try {
      if (!connection || connection.status !== 'ACTIVE') throw new MicrosoftIntegrationError('CONNECTION_NOT_FOUND', 404);
      const ids = job.kind === 'IMPORT'
        ? ((job.payload as { externalIds?: string[] }).externalIds ?? [])
        : (await this.db
            .select({ externalId: employees.externalId })
            .from(employees)
            .where(and(eq(employees.organizationId, job.organizationId), eq(employees.externalProvider, PROVIDER), eq(employees.externalTenantId, connection.tenantId), isNull(employees.deletedAt))))
            .flatMap((row) => (row.externalId ? [row.externalId] : []));

      const users = await this.graph().usersByIds(connection.tenantId, ids);
      counts.fetched = users.length;
      counts.missing = new Set(ids).size - new Set(users.map((user) => user.id)).size;
      const people = users.flatMap((user) => {
        const person = toDirectoryPerson(user);
        if (!person) counts.skipped += 1;
        return person ? [person] : [];
      });
      await this.apply(job.organizationId, connection.tenantId, job.kind as JobKind, people, counts);
      // Departments read from the directory feed the automatic department groups.
      await this.groups.refreshDepartmentGroups(job.organizationId);
      // A sync that completed without error and did not return someone means that account no longer exists (deleted in the directory).
      if (job.kind === 'SYNC') {
        const returned = new Set(users.flatMap((user) => (user.id ? [user.id] : [])));
        const plan = planDepartures(ids.length, ids.filter((id) => !returned.has(id)));
        counts.held = plan.held;
        if (plan.deactivate.length > 0) {
          const gone = await this.db
            .update(employees)
            .set({ status: 'INACTIVE', directoryActive: false, lastSyncedAt: new Date() })
            .where(and(eq(employees.organizationId, job.organizationId), eq(employees.externalProvider, PROVIDER), eq(employees.externalTenantId, connection.tenantId), inArray(employees.externalId, plan.deactivate), eq(employees.status, 'ACTIVE')))
            .returning({ id: employees.id });
          counts.deactivated += gone.length;
          await this.history.record(gone.map((g) => ({ organizationId: job.organizationId, employeeId: g.id, action: 'STATUS_CHANGED' as const, source: 'DIRECTORY' as const, changes: { fields: { status: { from: 'ACTIVE', to: 'INACTIVE' } }, reason: 'DIRECTORY_REMOVED' } })));
        }
      }
    } catch (error) {
      outcome = 'FAILED';
      errorCode = error instanceof MicrosoftIntegrationError ? error.code : 'SYNC_FAILED';
      // Technical details stay in the logs, with the error code only.
      this.logger.error(`Microsoft job ${jobId} (${job.kind}) failed with ${errorCode}.`);
    } finally {
      const finishedAt = new Date();
      await this.db.update(microsoftSyncJobs).set({ status: outcome, counts: { ...counts }, errorCode, finishedAt }).where(eq(microsoftSyncJobs.id, jobId));
      // Statuses and names may have changed: the Cyber League shows it at once (an inactive person leaves every ranking).
      await this.cache.delByPrefix(leaderboardCachePrefix(job.organizationId));
      if (connection) {
        await this.db
          .update(microsoftConnections)
          .set({ syncStatus: 'IDLE', syncStartedAt: null, lastSyncAt: finishedAt, lastSyncStatus: outcome, lastSyncErrorCode: errorCode, updatedAt: finishedAt })
          .where(eq(microsoftConnections.id, connection.id));
      }
      const automatic = (job.payload as { automatic?: boolean }).automatic === true;
      await this.audit.record({
        organizationId: job.organizationId,
        actorEmail: 'microsoft-sync',
        action: outcome === 'COMPLETED' ? 'MICROSOFT_JOB_COMPLETED' : 'MICROSOFT_JOB_FAILED',
        resourceType: 'microsoft_sync_job',
        resourceId: jobId,
        metadata: { kind: job.kind, automatic, ...counts, errorCode },
      });
      await this.warnIfNeeded(job.organizationId, connection ?? null, { automatic, outcome, errorCode, held: counts.held });
    }
  }

  /** Nobody watches an automatic sync: an administrator is told when it starts failing (once, not at every retry) and whenever
   * departures were held back. Never fails the job itself. */
  private async warnIfNeeded(organizationId: string, connection: typeof microsoftConnections.$inferSelect | null, run: { automatic: boolean; outcome: 'COMPLETED' | 'FAILED'; errorCode: string | null; held: number }) {
    const name = connection?.tenantName ?? 'Microsoft 365';
    const startedFailing = run.automatic && run.outcome === 'FAILED' && connection?.lastSyncStatus !== 'FAILED';
    try {
      if (startedFailing) {
        await this.notifications.notifyUsersWithPermission(organizationId, 'organization.settings.manage', {
          type: 'DIRECTORY_SYNC_ATTENTION',
          title: 'La synchronisation automatique de l’annuaire échoue',
          body: `La mise à jour automatique depuis ${name} n’a pas abouti. Les arrivées et départs ne sont plus repris tant que ce n’est pas réglé.`,
          link: '/settings/organization/integrations',
          metadata: { connectionId: connection?.id, errorCode: run.errorCode },
          groupKey: connection ? groupKeys.directorySync(connection.id) : undefined,
        });
      }
      if (run.held > 0) {
        await this.notifications.notifyUsersWithPermission(organizationId, 'organization.settings.manage', {
          type: 'DIRECTORY_SYNC_ATTENTION',
          title: 'Départs non appliqués par précaution',
          body: `${run.held} personne(s) ont disparu d’un coup de ${name}. Par sécurité, personne n’a été désactivé : vérifiez la connexion à l’annuaire, puis désactivez-les depuis la liste des employés s’il s’agit bien de départs.`,
          link: '/settings/organization/integrations',
          metadata: { connectionId: connection?.id, held: run.held },
          groupKey: connection ? groupKeys.directoryHeld(connection.id) : undefined,
          regroupBody: `Départs bloqués par précaution à plusieurs reprises (${run.held} personne(s) cette fois). Vérifiez la connexion à l’annuaire, puis désactivez-les depuis la liste des employés s’il s’agit bien de départs.`,
        });
      }
    } catch (error) {
      this.logger.warn(`Directory sync warning could not be sent: ${(error as Error).message}`);
    }
  }

  private async apply(organizationId: string, tenantId: string, kind: JobKind, people: DirectoryPerson[], counts: SyncCounts) {
    if (people.length === 0) return;
    const linked = await this.db
      .select()
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.externalProvider, PROVIDER), inArray(employees.externalId, people.map((p) => p.externalId))));
    const byExternalId = new Map(linked.map((row) => [row.externalId ?? '', row]));
    const erased = kind === 'IMPORT' ? await erasedDirectoryPeople(this.database, organizationId, PROVIDER, people) : new Set<string>();
    let seatRefused = 0;
    for (const person of people) {
      // A person erased at their request is not imported again from the directory, even if selected (decision of 2026-12-11).
      if (erased.has(person.externalId) && !byExternalId.has(person.externalId)) { counts.skipped += 1; continue; }
      try {
        if (kind === 'SYNC') await this.refreshLinked(organizationId, tenantId, person, byExternalId.get(person.externalId), counts);
        else await this.importSelected(organizationId, tenantId, person, byExternalId.get(person.externalId), counts);
      } catch (error) {
        // The organisation's collaborator cap (commercial/seats.ts, enforced by the database): this person is not added or reactivated, the rest of the run
        // continues, and the owner is told once. Any other error keeps its old behaviour (it ends the run).
        if (!isSeatLimitError(error)) throw error;
        seatRefused += 1;
        counts.errors += 1;
      }
    }
    if (seatRefused > 0) {
      this.logger.warn(`Directory sync for ${organizationId}: ${seatRefused} person(s) not added, the collaborator cap of the subscription is reached.`);
      try {
        await this.notifications.notifyUsersWithPermission(organizationId, 'organization.settings.manage', {
          type: 'SEAT_LIMIT_REACHED',
          title: 'La synchronisation de l’annuaire a atteint la limite de votre abonnement',
          body: `${seatRefused} personne${seatRefused > 1 ? 's n’ont' : ' n’a'} pas pu être ajoutée${seatRefused > 1 ? 's' : ''} : le nombre de collaborateurs de votre abonnement est atteint. Augmentez l’effectif depuis Paramètres > Abonnement.`,
          link: '/settings/organization/subscription',
          groupKey: groupKeys.seatLimit(organizationId),
        });
      } catch (error) {
        this.logger.warn(`Seat-limit notice could not be sent: ${(error as Error).message}`);
      }
    }
  }

  /** Sync: people already in Humely only. Removed or erased people are left alone. */
  private async refreshLinked(organizationId: string, tenantId: string, person: DirectoryPerson, row: typeof employees.$inferSelect | undefined, counts: SyncCounts) {
    if (!row || row.deletedAt || isErased(row)) { counts.skipped += 1; return; }
    if (row.email !== person.email && (await this.findAnyByEmail(organizationId, person.email))) { counts.errors += 1; return; }
    // The status follows the directory only when the account's state changes there (statusAfterSync).
    const status = statusAfterSync(row.directoryActive, person.active) ?? row.status;
    if (row.status === 'ACTIVE' && status === 'INACTIVE') counts.deactivated += 1;
    const next = this.directoryFields(person, tenantId, status);
    await this.db.update(employees).set(next).where(eq(employees.id, row.id));
    await this.history.record([{ organizationId, employeeId: row.id, action: 'UPDATED', source: 'DIRECTORY', changes: { fields: this.directoryDiff(row, next), ...(row.status === 'ACTIVE' && status === 'INACTIVE' ? { reason: 'DIRECTORY_DISABLED' } : {}) } }]);
    counts.updated += 1;
  }

  /** Import: exactly the selected people. Linking an existing manual person never duplicates them. A GDPR erasure removes the directory link
   * (EmployeesService.eraseData) but leaves fingerprints (opposition list, erasure-keys.ts): an erased person is shown as such in the picker and is
   * skipped here even if selected (apply()); a sync never brings them back. Adding them by hand stays possible if they really come back. */
  private async importSelected(organizationId: string, tenantId: string, person: DirectoryPerson, row: typeof employees.$inferSelect | undefined, counts: SyncCounts) {
    if (row) {
      if (isErased(row)) { counts.skipped += 1; return; }
      if (row.email !== person.email && (await this.findAnyByEmail(organizationId, person.email))) { counts.errors += 1; return; }
      const wasRemoved = Boolean(row.deletedAt);
      const next = this.directoryFields(person, tenantId, person.active ? 'ACTIVE' : 'INACTIVE');
      await this.db.update(employees).set({ ...next, deletedAt: null }).where(eq(employees.id, row.id));
      await this.history.record([{ organizationId, employeeId: row.id, action: wasRemoved ? 'RESTORED' : 'UPDATED', source: 'DIRECTORY', changes: { fields: this.directoryDiff(row, next) } }]);
      if (wasRemoved) counts.created += 1;
      else counts.updated += 1;
      return;
    }

    const sameAddress = await this.findAnyByEmail(organizationId, person.email);
    if (sameAddress) {
      if (isErased(sameAddress) || sameAddress.externalId) { counts.skipped += 1; return; }
      const next = this.directoryFields(person, tenantId, 'ACTIVE');
      await this.db
        .update(employees)
        .set({ ...next, externalProvider: PROVIDER, externalId: person.externalId, deletedAt: null })
        .where(eq(employees.id, sameAddress.id));
      await this.history.record([{ organizationId, employeeId: sameAddress.id, action: 'LINKED_TO_DIRECTORY', source: 'DIRECTORY', changes: { fields: this.directoryDiff(sameAddress, next) } }]);
      counts.linked += 1;
      return;
    }

    // A disabled account is only imported when it is linked already; a new disabled account is skipped.
    if (!person.active) { counts.skipped += 1; return; }
    // onConflictDoNothing: a concurrent import that inserted the same person first is not an error.
    const inserted = await this.db
      .insert(employees)
      .values({ organizationId, source: 'MICROSOFT_ENTRA', externalProvider: PROVIDER, externalId: person.externalId, ...this.directoryFields(person, tenantId, 'ACTIVE') })
      .onConflictDoNothing()
      .returning({ id: employees.id });
    if (inserted.length > 0) {
      counts.created += 1;
      const next = this.directoryFields(person, tenantId, 'ACTIVE');
      await this.history.record([{ organizationId, employeeId: inserted[0].id, action: 'CREATED', source: 'DIRECTORY', changes: { fields: diffFields({}, { email: next.email, firstName: next.firstName, lastName: next.lastName, department: next.department, jobTitle: next.jobTitle, company: next.company }) } }]);
    } else counts.skipped += 1;
  }

  private directoryFields(person: DirectoryPerson, tenantId: string, status: 'ACTIVE' | 'INACTIVE') {
    return { email: person.email, firstName: person.firstName, lastName: person.lastName, status, directoryActive: person.active, externalTenantId: tenantId, jobTitle: person.jobTitle, company: person.company, department: person.department, lastSyncedAt: new Date() };
  }

  private async findAnyByEmail(organizationId: string, email: string) {
    const [row] = await this.db.select().from(employees).where(and(eq(employees.organizationId, organizationId), eq(employees.email, email)));
    return row ?? null;
  }

  private async releaseLock(connectionId: string) {
    await this.db.update(microsoftConnections).set({ syncStatus: 'IDLE', syncStartedAt: null }).where(eq(microsoftConnections.id, connectionId));
  }

  /** Removes one directory link. Imported people and their history stay in Humely. */
  async disconnect(organizationId: string, connectionId: string, actor: Actor) {
    const [row] = await this.db
      .update(microsoftConnections)
      .set({ status: 'DISCONNECTED', syncStatus: 'IDLE', syncStartedAt: null, updatedAt: new Date() })
      .where(and(eq(microsoftConnections.id, connectionId), eq(microsoftConnections.organizationId, organizationId), eq(microsoftConnections.status, 'ACTIVE')))
      .returning({ id: microsoftConnections.id });
    if (!row) throw new MicrosoftIntegrationError('CONNECTION_NOT_FOUND', 404);
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'MICROSOFT_CONNECTION_REMOVED', resourceType: 'microsoft_connection', resourceId: connectionId });
    return { disconnected: true };
  }
}
