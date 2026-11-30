import { Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull, lt, ne, or } from 'drizzle-orm';
import { AuditService } from '../../audit/audit.service';
import { loadEffectivePermissions } from '../../auth/permissions.guard';
import { AUTH_SECRET } from '../../common/auth-secret';
import { decryptSecret, encryptSecret } from '../../common/crypto';
import { DatabaseService } from '../../db/database.service';
import { googleWorkspaceConnections, googleWorkspaceSyncJobs, oauthStates } from '../../db/schema';
import { hashOAuthState, newOAuthState } from '../microsoft/microsoft-oauth';
import { isAutoSyncInterval, nextAutoSyncAt } from '../microsoft/microsoft-sync-rules';
import { DirectoryPeopleService, type DirectoryContext } from '../directory/directory-people.service';
import { type DirectoryPerson, type JobKind, emptyCounts } from '../directory/directory-person';
import { GoogleDirectoryClient, type GoogleAuth } from './google-directory.client';
import { GoogleIntegrationError } from './google-errors';
import { authorizationUrl, checkWorkspaceAccount, directoryQuery, hasScope, idTokenClaims, isCustomerId, isGoogleUserId, isPageToken, isWorkspaceDomain, normalizeDomain, pkceChallenge, pkceVerifier } from './google-oauth';
import { toDirectoryPerson, type GoogleUser } from './google-user.mapper';
import { DIRECTORY_SCOPE, googleOperatorSetup, googleWorkspaceConfig, type GoogleWorkspaceConfig } from './google.config';

const PROVIDER = 'GOOGLE_WORKSPACE' as const;
const STATE_TTL_MS = 10 * 60_000;
/** A run that never reported back (worker crash) releases the lock after this delay. */
const STALE_SYNC_MS = 30 * 60_000;
const PICKER_PAGE = 50;
export const MAX_IMPORT_SELECTION = 500;
/** Purpose of the at-rest key of the refresh tokens (common/crypto.ts): distinct from SMTP passwords and TOTP seeds. */
const TOKEN_PURPOSE = 'google-workspace';
/** Screens the consent can return to. Anything else falls back to the integrations page. */
export const RETURN_TARGETS = ['/settings/organization/integrations', '/dashboard?quickstart=1', '/employees?quickstart=1', '/employees?directory=1'] as const;
const DEFAULT_RETURN = RETURN_TARGETS[0];
const UNIQUE_VIOLATION = '23505';

type Actor = { userId: string; email: string };
type JobActor = { userId: string | null; email: string };
export const AUTO_SYNC_ACTOR: JobActor = { userId: null, email: 'google-workspace-auto-sync' };
type Connection = typeof googleWorkspaceConnections.$inferSelect;

/**
 * Google Workspace directories of one organisation: the same product as the Microsoft 365 integration (several directories, import of a selection,
 * refresh of the people already linked, automatic sync, departures with a safeguard), on Google's authorisation model — an OAuth grant by a Workspace
 * administrator whose refresh token is stored encrypted. Every method receives the organisation from the authenticated context (or the single-use
 * OAuth state), never from the request body, and every connection is read inside that organisation.
 *
 * This is a directory integration ONLY: the grant reads users; nobody ever signs in to Humely with Google.
 */
@Injectable()
export class GoogleWorkspaceService {
  private readonly logger = new Logger(GoogleWorkspaceService.name);
  private directoryClient: GoogleDirectoryClient | null = null;

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly people: DirectoryPeopleService,
  ) {}

  private get db() {
    return this.database.client;
  }

  private requireConfig(): GoogleWorkspaceConfig {
    const config = googleWorkspaceConfig();
    if (!config) throw new GoogleIntegrationError('NOT_CONFIGURED', 503);
    return config;
  }

  private client(): GoogleDirectoryClient {
    if (!this.directoryClient) this.directoryClient = new GoogleDirectoryClient(this.requireConfig(), undefined, undefined, undefined, (message) => this.logger.warn(message));
    return this.directoryClient;
  }

  private context(connection: Connection): DirectoryContext {
    return { organizationId: connection.organizationId, provider: PROVIDER, source: PROVIDER, tenantId: connection.customerId, label: connection.domain };
  }

  private async activeConnections(organizationId: string) {
    return this.db.select().from(googleWorkspaceConnections).where(and(eq(googleWorkspaceConnections.organizationId, organizationId), eq(googleWorkspaceConnections.status, 'ACTIVE')));
  }

  private async activeConnection(organizationId: string, connectionId: string): Promise<Connection> {
    const [connection] = await this.db
      .select()
      .from(googleWorkspaceConnections)
      .where(and(eq(googleWorkspaceConnections.id, connectionId), eq(googleWorkspaceConnections.organizationId, organizationId), eq(googleWorkspaceConnections.status, 'ACTIVE')));
    if (!connection) throw new GoogleIntegrationError('CONNECTION_NOT_FOUND', 404);
    return connection;
  }

  /** The decrypted grant of a connection. A connection without a readable token (wiped, or the at-rest key changed) needs a new authorisation. */
  private auth(connection: Connection): GoogleAuth {
    if (connection.authStatus !== 'OK' || !connection.refreshTokenEncrypted) throw new GoogleIntegrationError('REAUTH_REQUIRED', 409);
    try {
      return { key: connection.id, refreshToken: decryptSecret(connection.refreshTokenEncrypted, TOKEN_PURPOSE) };
    } catch {
      this.logger.error(`Google Workspace connection ${connection.id}: the stored grant cannot be decrypted (at-rest key changed?).`);
      throw new GoogleIntegrationError('REAUTH_REQUIRED', 409);
    }
  }

  /** Google refused the grant for good: the connection waits for an administrator to reconnect. Imported people and settings stay. */
  private async markReauthRequired(connection: Connection) {
    await this.db
      .update(googleWorkspaceConnections)
      .set({ authStatus: 'REAUTH_REQUIRED', updatedAt: new Date() })
      .where(and(eq(googleWorkspaceConnections.id, connection.id), eq(googleWorkspaceConnections.organizationId, connection.organizationId)));
    await this.audit.record({ organizationId: connection.organizationId, actorEmail: 'google-workspace', action: 'GOOGLE_AUTHORIZATION_LOST', resourceType: 'google_workspace_connection', resourceId: connection.id });
  }

  /** Runs a Directory API call for a connection; a revoked grant flags the connection instead of surfacing as a generic error. */
  private async withGrant<T>(connection: Connection, call: (auth: GoogleAuth) => Promise<T>): Promise<T> {
    const auth = this.auth(connection);
    try {
      return await call(auth);
    } catch (error) {
      if (error instanceof GoogleIntegrationError && error.code === 'TOKEN_REVOKED') {
        this.client().forget(auth);
        await this.markReauthRequired(connection);
        throw new GoogleIntegrationError('REAUTH_REQUIRED', 409);
      }
      throw error;
    }
  }

  async status(organizationId: string, options: { operator?: boolean } = {}) {
    const connections = await this.activeConnections(organizationId);
    const rows = await Promise.all(connections.map(async (connection) => ({
      id: connection.id,
      // Same shape as the Microsoft status, so the shared screens read both: the Workspace customer id is the "tenant", its domain the name.
      tenantId: connection.customerId,
      tenantName: connection.domain,
      domain: connection.domain,
      authorizedEmail: connection.authorizedEmail,
      authStatus: connection.authStatus,
      syncStatus: connection.syncStatus,
      connectedAt: connection.connectedAt,
      lastSyncAt: connection.lastSyncAt,
      lastSyncStatus: connection.lastSyncStatus,
      lastSyncErrorCode: connection.lastSyncErrorCode,
      autoSyncEnabled: connection.autoSyncEnabled,
      autoSyncIntervalHours: connection.autoSyncIntervalHours,
      nextAutoSyncAt: connection.authStatus === 'OK' ? nextAutoSyncAt(connection) : null,
      importedCount: await this.people.importedCount(this.context(connection)),
    })));
    return { configured: googleWorkspaceConfig() !== null, connections: rows, ...(options.operator ? { setup: googleOperatorSetup() } : {}) };
  }

  /** Step 1: a single-use, expiring state bound to this organisation, this administrator and the domain typed; PKCE on top. */
  async beginConnect(organizationId: string, actor: Actor, domainInput: string, returnTo?: string): Promise<{ authorizationUrl: string }> {
    const config = this.requireConfig();
    const domain = normalizeDomain(domainInput ?? '');
    if (!isWorkspaceDomain(domain)) throw new GoogleIntegrationError('INVALID_DOMAIN', 400);
    const target = (RETURN_TARGETS as readonly string[]).includes(returnTo ?? '') ? returnTo! : DEFAULT_RETURN;
    const state = newOAuthState();
    await this.db.insert(oauthStates).values({ tokenHash: hashOAuthState(state), organizationId, actorUserId: actor.userId, provider: PROVIDER, expectedTenantId: domain, returnTo: target, expiresAt: new Date(Date.now() + STATE_TTL_MS) });
    await this.db.delete(oauthStates).where(and(eq(oauthStates.organizationId, organizationId), lt(oauthStates.expiresAt, new Date())));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'GOOGLE_CONNECTION_STARTED', resourceType: 'organization', resourceId: organizationId, metadata: { domain } });
    return { authorizationUrl: authorizationUrl(config, { state, domain, codeChallenge: pkceChallenge(pkceVerifier(state, AUTH_SECRET)) }) };
  }

  /**
   * Step 2, from the browser redirect (no session): the state alone identifies the attempt, and its consumption is atomic, so a replayed callback
   * cannot succeed twice. Only a state created for Google is accepted here. Every check runs before anything is stored; any refusal after the code
   * was exchanged revokes the grant Google just issued, so no unused access to a directory is ever left behind.
   */
  async completeConnect(query: { state?: string; code?: string; error?: string; scope?: string }): Promise<{ organizationId: string; returnTo: string; renewed: boolean }> {
    this.requireConfig();
    if (!query.state) throw new GoogleIntegrationError('INVALID_STATE', 400);
    const [attempt] = await this.db
      .update(oauthStates)
      .set({ consumedAt: new Date() })
      .where(and(eq(oauthStates.tokenHash, hashOAuthState(query.state)), eq(oauthStates.provider, PROVIDER), isNull(oauthStates.consumedAt)))
      .returning();
    if (!attempt) throw new GoogleIntegrationError('INVALID_STATE', 400);
    try {
      const { renewed } = await this.finishConnect(attempt, query.state, query);
      return { organizationId: attempt.organizationId, returnTo: attempt.returnTo ?? DEFAULT_RETURN, renewed };
    } catch (error) {
      if (error instanceof GoogleIntegrationError) error.returnTo = attempt.returnTo ?? DEFAULT_RETURN;
      throw error;
    }
  }

  private async finishConnect(attempt: typeof oauthStates.$inferSelect, state: string, query: { code?: string; error?: string }): Promise<{ renewed: boolean }> {
    if (attempt.expiresAt.getTime() < Date.now()) throw new GoogleIntegrationError('STATE_EXPIRED', 400);
    if (query.error || !query.code) throw new GoogleIntegrationError('CONSENT_DENIED', 400);
    const expectedDomain = attempt.expectedTenantId ?? '';

    const grant = await this.client().exchangeCode(query.code, pkceVerifier(state, AUTH_SECRET));
    const issued = grant.refreshToken ?? grant.accessToken;
    try {
      if (!hasScope(grant.scope, DIRECTORY_SCOPE)) throw new GoogleIntegrationError('SCOPE_MISSING', 400);
      if (!grant.refreshToken) throw new GoogleIntegrationError('CONSENT_DENIED', 400);
      const claims = idTokenClaims(grant.idToken);
      const account = checkWorkspaceAccount(expectedDomain, claims);
      if (account !== 'OK') throw new GoogleIntegrationError(account, 400);

      // The Humely administrator who started the connection must still be allowed to manage integrations.
      const permissions = await loadEffectivePermissions(this.database, attempt.actorUserId, attempt.organizationId);
      if (!permissions.includes('organization.settings.manage')) throw new GoogleIntegrationError('NOT_ALLOWED', 403);

      // Reading one user proves the grant really reads the directory (a non-admin account consents, but gets 403 here) and names the Workspace.
      const probeAuth: GoogleAuth = { key: `probe:${attempt.id}`, refreshToken: grant.refreshToken };
      this.client().primeAccessToken(probeAuth, grant.accessToken, grant.expiresIn);
      const probe = await this.client().userPage(probeAuth, { maxResults: 1 });
      this.client().forget(probeAuth);
      const customerId = probe.users[0]?.customerId ?? null;
      if (!isCustomerId(customerId)) throw new GoogleIntegrationError('PERMISSION_DENIED', 403);

      const domain = claims.hd ?? expectedDomain;
      const renewed = await this.link(attempt, { customerId, domain, authorizedEmail: claims.email, refreshToken: grant.refreshToken, scopes: grant.scope });
      return { renewed };
    } catch (error) {
      await this.client().revoke(issued);
      if (error instanceof GoogleIntegrationError && error.code === 'TOKEN_REVOKED') throw new GoogleIntegrationError('CONSENT_DENIED', 400);
      throw error;
    }
  }

  /**
   * Stores the grant. The same Workspace already linked to THIS organisation is a renewal (a lost or expired authorisation): the new grant replaces
   * the old one, which is revoked. Linked to ANOTHER organisation: refused — one Workspace feeds one organisation.
   */
  private async link(attempt: typeof oauthStates.$inferSelect, input: { customerId: string; domain: string; authorizedEmail: string | null; refreshToken: string; scopes: string }): Promise<boolean> {
    const organizationId = attempt.organizationId;
    const [current] = await this.db.select().from(googleWorkspaceConnections).where(and(eq(googleWorkspaceConnections.customerId, input.customerId), eq(googleWorkspaceConnections.status, 'ACTIVE')));
    if (current && current.organizationId !== organizationId) throw new GoogleIntegrationError('CUSTOMER_ALREADY_LINKED', 409);
    const now = new Date();
    const grantColumns = { domain: input.domain, authorizedEmail: input.authorizedEmail, refreshTokenEncrypted: encryptSecret(input.refreshToken, TOKEN_PURPOSE), grantedScopes: input.scopes, authStatus: 'OK', updatedAt: now };

    if (current) {
      const previous = current.refreshTokenEncrypted;
      // A failure that only said « the authorisation is gone » is over once it is renewed: the screen must not keep showing it until the next sync.
      const staleAuthError = current.lastSyncErrorCode === 'REAUTH_REQUIRED' || current.lastSyncErrorCode === 'TOKEN_REVOKED';
      await this.db.update(googleWorkspaceConnections).set({ ...grantColumns, ...(staleAuthError ? { lastSyncStatus: null, lastSyncErrorCode: null } : {}) }).where(and(eq(googleWorkspaceConnections.id, current.id), eq(googleWorkspaceConnections.organizationId, organizationId)));
      if (previous) {
        try { await this.client().revoke(decryptSecret(previous, TOKEN_PURPOSE)); } catch { /* unreadable old grant: nothing to revoke from here */ }
      }
      await this.audit.record({ organizationId, actorEmail: 'google-workspace-consent', action: 'GOOGLE_CONNECTION_RENEWED', resourceType: 'google_workspace_connection', resourceId: current.id, metadata: { customerId: input.customerId, domain: input.domain } });
      return true;
    }

    try {
      const [row] = await this.db
        .insert(googleWorkspaceConnections)
        .values({ organizationId, customerId: input.customerId, status: 'ACTIVE', connectedBy: attempt.actorUserId, connectedAt: now, ...grantColumns })
        .returning({ id: googleWorkspaceConnections.id });
      await this.audit.record({ organizationId, actorEmail: 'google-workspace-consent', action: 'GOOGLE_CONNECTION_CREATED', resourceType: 'google_workspace_connection', resourceId: row.id, metadata: { customerId: input.customerId, domain: input.domain } });
    } catch (error) {
      // Two organisations completing a consent for the same Workspace at the same instant: the unique index lets one win.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new GoogleIntegrationError('CUSTOMER_ALREADY_LINKED', 409);
      throw error;
    }
    return false;
  }

  /** Picker: one page of the directory at a time (the browser never receives the whole Workspace); each person says what importing would do. */
  async picker(organizationId: string, connectionId: string, options: { search?: string; cursor?: string }) {
    const connection = await this.activeConnection(organizationId, connectionId);
    const query = directoryQuery(options.search);
    if (options.search?.trim() && !query) return { users: [], nextCursor: null };
    if (options.cursor !== undefined && !isPageToken(options.cursor)) throw new GoogleIntegrationError('INVALID_CURSOR', 400);
    const page = await this.withGrant(connection, (auth) => this.client().userPage(auth, { maxResults: PICKER_PAGE, query, pageToken: options.cursor ?? null }));

    const users = this.ownUsers(connection, page.users);
    const people = users.map((raw) => ({ raw, person: toDirectoryPerson(raw) }));
    const statuses = await this.people.pickerStatuses(organizationId, PROVIDER, people.flatMap(({ person }) => (person ? [person] : [])));
    return {
      users: people.map(({ raw, person }) => {
        if (!person) {
          const organization = raw.organizations?.[0];
          return { externalId: raw.id ?? null, displayName: raw.name?.fullName ?? null, firstName: null, lastName: null, email: null, jobTitle: organization?.title ?? null, company: organization?.name ?? null, department: organization?.department ?? null, orgUnitPath: raw.orgUnitPath ?? null, status: 'NO_EMAIL' as const, importable: false };
        }
        const verdict = statuses.get(person.externalId) ?? { status: 'NEW' as const, importable: true };
        return { externalId: person.externalId, displayName: `${person.firstName} ${person.lastName}`.trim(), firstName: person.firstName, lastName: person.lastName, email: person.email, jobTitle: person.jobTitle, company: person.company, department: person.department, orgUnitPath: person.orgUnitPath ?? null, status: verdict.status, importable: verdict.importable };
      }),
      nextCursor: page.nextPageToken && isPageToken(page.nextPageToken) ? page.nextPageToken : null,
    };
  }

  /**
   * Defence in depth: the grant reads `my_customer`, the Workspace of the administrator who consented. A user of another Workspace can only appear
   * if the grant changed hands (an administrator of another Workspace reconnected): such records are never shown nor written.
   */
  private ownUsers(connection: Connection, users: GoogleUser[]): GoogleUser[] {
    const foreign = users.filter((user) => user.customerId && user.customerId !== connection.customerId);
    if (foreign.length > 0) {
      this.logger.error(`Google Workspace connection ${connection.id}: ${foreign.length} user(s) of another Workspace returned; ignored.`);
      throw new GoogleIntegrationError('PERMISSION_DENIED', 403);
    }
    return users;
  }

  async startImport(organizationId: string, connectionId: string, actor: Actor, externalIds: string[]): Promise<{ jobId: string }> {
    const selection = [...new Set(externalIds.filter(isGoogleUserId))];
    if (selection.length === 0) throw new GoogleIntegrationError('NO_SELECTION', 400);
    if (selection.length > MAX_IMPORT_SELECTION) throw new GoogleIntegrationError('TOO_MANY_SELECTED', 400);
    return this.startJob(organizationId, connectionId, actor, 'IMPORT', { externalIds: selection });
  }

  /** Refreshes the people already linked to Humely. It never creates anyone. */
  async startSync(organizationId: string, connectionId: string, actor: Actor): Promise<{ jobId: string }> {
    return this.startJob(organizationId, connectionId, actor, 'SYNC', {});
  }

  /** The scheduler's entry point: same job and same lock as the button, started by nobody. */
  async startAutomaticSync(organizationId: string, connectionId: string): Promise<{ jobId: string }> {
    return this.startJob(organizationId, connectionId, AUTO_SYNC_ACTOR, 'SYNC', { automatic: true });
  }

  async setAutoSync(organizationId: string, connectionId: string, actor: Actor, input: { enabled: boolean; intervalHours?: number }) {
    const connection = await this.activeConnection(organizationId, connectionId);
    if (input.intervalHours !== undefined && !isAutoSyncInterval(input.intervalHours)) throw new GoogleIntegrationError('INVALID_INTERVAL', 400);
    const intervalHours = input.intervalHours ?? connection.autoSyncIntervalHours;
    await this.db
      .update(googleWorkspaceConnections)
      .set({ autoSyncEnabled: input.enabled, autoSyncIntervalHours: intervalHours, updatedAt: new Date() })
      .where(and(eq(googleWorkspaceConnections.id, connection.id), eq(googleWorkspaceConnections.organizationId, organizationId)));
    await this.audit.record({
      organizationId, actorEmail: actor.email, action: 'GOOGLE_AUTO_SYNC_CHANGED', resourceType: 'google_workspace_connection', resourceId: connection.id,
      metadata: { from: { enabled: connection.autoSyncEnabled, intervalHours: connection.autoSyncIntervalHours }, to: { enabled: input.enabled, intervalHours } },
    });
    return { autoSyncEnabled: input.enabled, autoSyncIntervalHours: intervalHours, nextAutoSyncAt: nextAutoSyncAt({ autoSyncEnabled: input.enabled, autoSyncIntervalHours: intervalHours, lastSyncAt: connection.lastSyncAt }) };
  }

  private async startJob(organizationId: string, connectionId: string, actor: JobActor, kind: JobKind, payload: Record<string, unknown>): Promise<{ jobId: string }> {
    const connection = await this.activeConnection(organizationId, connectionId);
    if (connection.authStatus !== 'OK') throw new GoogleIntegrationError('REAUTH_REQUIRED', 409);
    const [locked] = await this.db
      .update(googleWorkspaceConnections)
      .set({ syncStatus: 'RUNNING', syncStartedAt: new Date(), updatedAt: new Date() })
      .where(and(
        eq(googleWorkspaceConnections.id, connection.id),
        eq(googleWorkspaceConnections.organizationId, organizationId),
        or(ne(googleWorkspaceConnections.syncStatus, 'RUNNING'), lt(googleWorkspaceConnections.syncStartedAt, new Date(Date.now() - STALE_SYNC_MS))),
      ))
      .returning({ id: googleWorkspaceConnections.id });
    if (!locked) throw new GoogleIntegrationError('SYNC_IN_PROGRESS', 409);

    try {
      const [job] = await this.db
        .insert(googleWorkspaceSyncJobs)
        .values({ organizationId, connectionId: connection.id, kind, payload, status: 'QUEUED', counts: emptyCounts(), createdBy: actor.userId })
        .returning({ id: googleWorkspaceSyncJobs.id });
      await this.audit.record({ organizationId, actorEmail: actor.email, action: kind === 'IMPORT' ? 'GOOGLE_USERS_IMPORT_STARTED' : 'GOOGLE_SYNC_STARTED', resourceType: 'google_workspace_sync_job', resourceId: job.id, metadata: { selected: (payload.externalIds as string[] | undefined)?.length ?? 0, automatic: payload.automatic === true } });
      return { jobId: job.id };
    } catch (error) {
      await this.releaseLock(connection.id);
      throw error;
    }
  }

  async syncJob(organizationId: string, jobId: string) {
    const [job] = await this.db.select().from(googleWorkspaceSyncJobs).where(and(eq(googleWorkspaceSyncJobs.id, jobId), eq(googleWorkspaceSyncJobs.organizationId, organizationId)));
    if (!job) throw new GoogleIntegrationError('CONNECTION_NOT_FOUND', 404);
    return { id: job.id, kind: job.kind, status: job.status, counts: job.counts, errorCode: job.errorCode, startedAt: job.startedAt, finishedAt: job.finishedAt };
  }

  /** Worker entry point. Always releases the lock. A job that already left QUEUED is ignored, so a retry is harmless. */
  async runJob(jobId: string): Promise<void> {
    const [job] = await this.db.select().from(googleWorkspaceSyncJobs).where(eq(googleWorkspaceSyncJobs.id, jobId));
    if (!job || job.status !== 'QUEUED') return;
    const [connection] = await this.db.select().from(googleWorkspaceConnections).where(and(eq(googleWorkspaceConnections.id, job.connectionId), eq(googleWorkspaceConnections.organizationId, job.organizationId)));
    await this.db.update(googleWorkspaceSyncJobs).set({ status: 'RUNNING', startedAt: new Date() }).where(eq(googleWorkspaceSyncJobs.id, jobId));

    const counts = emptyCounts();
    let outcome: 'COMPLETED' | 'FAILED' = 'COMPLETED';
    let errorCode: string | null = null;
    let reauthRequired = false;
    try {
      if (!connection || connection.status !== 'ACTIVE') throw new GoogleIntegrationError('CONNECTION_NOT_FOUND', 404);
      const ctx = this.context(connection);
      const ids = job.kind === 'IMPORT' ? ((job.payload as { externalIds?: string[] }).externalIds ?? []).filter(isGoogleUserId) : await this.people.linkedIds(ctx);
      const { users, notFound } = await this.withGrant(connection, (auth) => this.client().usersByIds(auth, ids));
      const own = this.ownUsers(connection, users);
      counts.fetched = own.length;
      counts.missing = notFound.length;
      const people = own.flatMap((user): DirectoryPerson[] => {
        const person = toDirectoryPerson(user);
        if (!person) counts.skipped += 1;
        return person ? [person] : [];
      });
      await this.people.apply(ctx, job.kind as JobKind, people, counts);
      // Only a definite "does not exist" (404, or absent from a complete listing) counts as a departure: an error aborts the run above.
      if (job.kind === 'SYNC') await this.people.deactivateMissing(ctx, ids.length, notFound, counts);
    } catch (error) {
      outcome = 'FAILED';
      errorCode = error instanceof GoogleIntegrationError ? error.code : 'SYNC_FAILED';
      reauthRequired = errorCode === 'REAUTH_REQUIRED';
      // Technical details stay in the logs, with the error code only.
      this.logger.error(`Google Workspace job ${jobId} (${job.kind}) failed with ${errorCode}.`);
    } finally {
      const finishedAt = new Date();
      await this.db.update(googleWorkspaceSyncJobs).set({ status: outcome, counts: { ...counts }, errorCode, finishedAt }).where(eq(googleWorkspaceSyncJobs.id, jobId));
      try {
        await this.people.afterRun(job.organizationId);
      } catch (error) {
        this.logger.warn(`Post-run refresh failed for ${job.organizationId}: ${(error as Error).message}`);
      }
      if (connection) {
        await this.db
          .update(googleWorkspaceConnections)
          .set({ syncStatus: 'IDLE', syncStartedAt: null, lastSyncAt: finishedAt, lastSyncStatus: outcome, lastSyncErrorCode: errorCode, updatedAt: finishedAt })
          .where(eq(googleWorkspaceConnections.id, connection.id));
      }
      const automatic = (job.payload as { automatic?: boolean }).automatic === true;
      await this.audit.record({ organizationId: job.organizationId, actorEmail: 'google-workspace-sync', action: outcome === 'COMPLETED' ? 'GOOGLE_JOB_COMPLETED' : 'GOOGLE_JOB_FAILED', resourceType: 'google_workspace_sync_job', resourceId: jobId, metadata: { kind: job.kind, automatic, ...counts, errorCode } });
      if (connection) await this.people.warnIfNeeded(job.organizationId, { id: connection.id, name: `Google Workspace (${connection.domain})`, lastSyncStatus: connection.lastSyncStatus }, { automatic, outcome, errorCode, held: counts.held, reauthRequired });
    }
  }

  private async releaseLock(connectionId: string) {
    await this.db.update(googleWorkspaceConnections).set({ syncStatus: 'IDLE', syncStartedAt: null }).where(eq(googleWorkspaceConnections.id, connectionId));
  }

  /**
   * Removes one directory link: the stored grant is wiped first, then revoked at Google (best effort — even if Google is unreachable, Humely no longer
   * holds anything that opens the directory). Imported people and their history stay in Humely.
   */
  async disconnect(organizationId: string, connectionId: string, actor: Actor) {
    const [row] = await this.db
      .select()
      .from(googleWorkspaceConnections)
      .where(and(eq(googleWorkspaceConnections.id, connectionId), eq(googleWorkspaceConnections.organizationId, organizationId), eq(googleWorkspaceConnections.status, 'ACTIVE')));
    if (!row) throw new GoogleIntegrationError('CONNECTION_NOT_FOUND', 404);
    await this.db
      .update(googleWorkspaceConnections)
      .set({ status: 'DISCONNECTED', syncStatus: 'IDLE', syncStartedAt: null, refreshTokenEncrypted: null, updatedAt: new Date() })
      .where(and(eq(googleWorkspaceConnections.id, connectionId), eq(googleWorkspaceConnections.organizationId, organizationId)));
    let revoked = false;
    if (row.refreshTokenEncrypted && googleWorkspaceConfig()) {
      try {
        revoked = await this.client().revoke(decryptSecret(row.refreshTokenEncrypted, TOKEN_PURPOSE));
      } catch {
        revoked = false;
      }
    }
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'GOOGLE_CONNECTION_REMOVED', resourceType: 'google_workspace_connection', resourceId: connectionId, metadata: { revokedAtGoogle: revoked } });
    return { disconnected: true, revokedAtGoogle: revoked };
  }
}
