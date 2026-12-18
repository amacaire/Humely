import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { and, count, desc, eq, gt, inArray, isNull, lt, ne } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { loadEffectivePermissions } from '../auth/permissions.guard';
import { AppException } from '../common/app-exception';
import { AUTH_SECRET } from '../common/auth-secret';
import { DatabaseService } from '../db/database.service';
import { oauthStates, sentinelAgentChunks, sentinelAgents, sentinelConnections, sentinelEnrollmentKeys, sentinelFindingEvents, sentinelFindings, sentinelSyncRuns } from '../db/schema';
import { enrollmentKeyState } from './engine/agent-deployment';
import { MicrosoftIntegrationError } from '../integrations/microsoft/microsoft-errors';
import { adminConsentUrl, hashOAuthState, isTenantId, newOAuthState } from '../integrations/microsoft/microsoft-oauth';
import { proveTenantAdmin } from '../integrations/microsoft/microsoft-admin-proof';
import { adminSignInUrl, oidcFlowSecrets } from '../integrations/microsoft/microsoft-oidc';
import { UPLOAD_LIMITS } from './engine/ad-protocol';
import { missingPermissions, permissionRefusal, REQUIRED_GRAPH_PERMISSIONS, unexpectedPermissions } from './engine/entra-normalize';
import { isStale } from './engine/run-health';
import { SentinelAnalysisService } from './sentinel-analysis.service';
import { SentinelSyncService } from './sentinel-sync.service';
import { sentinelMicrosoftConfig } from './sentinel.config';

/** The admin consent (step 1 → 2). */
const PROVIDER = 'SENTINEL_ENTRA';
/** The sign-in proving that the person administers the tenant (step 2 → 3). */
const PROOF_PROVIDER = 'SENTINEL_ENTRA_PROOF';
const STATE_TTL_MS = 10 * 60_000;
const UNIQUE_VIOLATION = '23505';

type Actor = { userId: string; email: string };
export type CallbackParams = { state?: string; tenant?: string; admin_consent?: string; error?: string; code?: string };

export class SentinelConnectError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Connections of one organisation. Each method takes the organisation from the session (or the single-use state), and nothing returned ever contains a secret. */
@Injectable()
export class SentinelConnectionsService {
  private readonly logger = new Logger(SentinelConnectionsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly sync: SentinelSyncService,
    private readonly analysis: SentinelAnalysisService,
  ) {}

  private get db() {
    return this.database.client;
  }

  async list(organizationId: string) {
    const rows = await this.db.select().from(sentinelConnections).where(and(eq(sentinelConnections.organizationId, organizationId), ne(sentinelConnections.status, 'REVOKED'))).orderBy(sentinelConnections.createdAt);
    const agents = await this.db.select({ id: sentinelAgents.id, connectionId: sentinelAgents.connectionId, name: sentinelAgents.name, status: sentinelAgents.status, enrolledAt: sentinelAgents.enrolledAt, enrollmentExpiresAt: sentinelAgents.enrollmentExpiresAt, lastSeenAt: sentinelAgents.lastSeenAt, agentVersion: sentinelAgents.agentVersion, health: sentinelAgents.health, revokedAt: sentinelAgents.revokedAt, hostname: sentinelAgents.hostname, enrollmentKeyId: sentinelAgents.enrollmentKeyId, keyRotatedAt: sentinelAgents.keyRotatedAt, revocationReason: sentinelAgents.revocationReason, createdAt: sentinelAgents.createdAt }).from(sentinelAgents).where(eq(sentinelAgents.organizationId, organizationId)).orderBy(desc(sentinelAgents.createdAt));
    // Deployment keys: never their hash. Shown while useful, and for 7 days after they stop being so.
    const now = new Date();
    const keys = (await this.db.select({ id: sentinelEnrollmentKeys.id, connectionId: sentinelEnrollmentKeys.connectionId, label: sentinelEnrollmentKeys.label, maxUses: sentinelEnrollmentKeys.maxUses, usedCount: sentinelEnrollmentKeys.usedCount, expiresAt: sentinelEnrollmentKeys.expiresAt, revokedAt: sentinelEnrollmentKeys.revokedAt, lastUsedAt: sentinelEnrollmentKeys.lastUsedAt, deploymentMode: sentinelEnrollmentKeys.deploymentMode, settings: sentinelEnrollmentKeys.settings, createdAt: sentinelEnrollmentKeys.createdAt })
      .from(sentinelEnrollmentKeys).where(and(eq(sentinelEnrollmentKeys.organizationId, organizationId), gt(sentinelEnrollmentKeys.createdAt, new Date(now.getTime() - 37 * 86_400_000)))).orderBy(desc(sentinelEnrollmentKeys.createdAt)))
      .map((key) => ({ ...key, state: enrollmentKeyState(key, now) }))
      .filter((key) => key.state === 'ACTIVE' || now.getTime() - Math.max(key.expiresAt.getTime() < now.getTime() ? key.expiresAt.getTime() : 0, key.revokedAt?.getTime() ?? 0, key.lastUsedAt?.getTime() ?? 0) < 7 * 86_400_000);
    const settings = await this.analysis.settings(organizationId);
    return {
      microsoftConfigured: sentinelMicrosoftConfig() !== null,
      requiredPermissions: REQUIRED_GRAPH_PERMISSIONS,
      connections: rows.map((row) => ({
        id: row.id, kind: row.kind, label: row.label, status: row.status, tenantId: row.tenantId, domainName: row.domainName,
        grantedPermissions: row.grantedPermissions, missingPermissions: row.kind === 'ENTRA' ? missingPermissions(row.grantedPermissions as string[]) : [],
        coverage: row.coverage, posture: row.kind === 'AD' ? row.posture : undefined,
        syncStatus: row.syncStatus, syncStartedAt: row.syncStartedAt, lastRunAt: row.lastRunAt, lastRunStatus: row.lastRunStatus, lastErrorCode: row.lastErrorCode, lastSuccessAt: row.lastSuccessAt, stale: isStale(row.lastSuccessAt, settings.staleAfterHours, now.getTime()), baselineAt: row.baselineAt, autoSyncEnabled: row.autoSyncEnabled, createdAt: row.createdAt,
        agents: agents.filter((agent) => agent.connectionId === row.id),
        enrollmentKeys: row.kind === 'AD' ? keys.filter((key) => key.connectionId === row.id) : [],
      })),
    };
  }

  /**
   * Step 1: a random, expiring, single-use state tied to this organisation, this admin and the tenant typed, then Microsoft's admin consent.
   * Whether the tenant is linked to another organisation is not said here: anyone can type any tenant id, and the answer would tell them who uses Sentinel.
   * It is checked once the person has proved they administer that tenant (step 3).
   */
  async beginMicrosoftConnect(organizationId: string, actor: Actor, tenantId: string) {
    const config = sentinelMicrosoftConfig();
    if (!config) throw new AppException('NOT_CONFIGURED', 'La connexion Microsoft 365 de Sentinel n’est pas activée sur ce serveur.', HttpStatus.SERVICE_UNAVAILABLE);
    if (!isTenantId(tenantId)) throw new AppException('INVALID_TENANT', 'L’identifiant de l’annuaire n’a pas le bon format.', HttpStatus.BAD_REQUEST);
    const [here] = await this.db.select({ id: sentinelConnections.id }).from(sentinelConnections).where(and(eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.tenantId, tenantId), eq(sentinelConnections.status, 'ACTIVE')));
    if (here) throw new AppException('ALREADY_CONNECTED', 'Cet annuaire est déjà connecté à Sentinel.', HttpStatus.CONFLICT);
    const state = await this.newState(PROVIDER, organizationId, actor.userId, tenantId);
    await this.db.delete(oauthStates).where(and(eq(oauthStates.organizationId, organizationId), lt(oauthStates.expiresAt, new Date())));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_CONNECTION_STARTED', resourceType: 'sentinel_connection', metadata: { tenantId, kind: 'ENTRA' } });
    return { authorizationUrl: adminConsentUrl(config, state, tenantId) };
  }

  private async newState(provider: string, organizationId: string, actorUserId: string, tenantId: string) {
    const state = newOAuthState();
    await this.db.insert(oauthStates).values({ tokenHash: hashOAuthState(state), organizationId, actorUserId, provider, expectedTenantId: tenantId, returnTo: '/sentinel/connections', expiresAt: new Date(Date.now() + STATE_TTL_MS) });
    return state;
  }

  /**
   * Every redirect from Microsoft lands here, with no session: the single-use state alone identifies the attempt, and what it was issued for (consent or
   * sign-in) decides what happens, never the parameters of the URL. Consumed atomically, so a replay fails.
   *  - After the consent (step 2): nothing is trusted, since `tenant` and `admin_consent` come from the browser. The admin is sent to sign in to that tenant.
   *  - After the sign-in (step 3): the ID token must name that tenant, and the directory must show the person as an administrator able to consent.
   *    Only then is the tenant linked.
   */
  async completeMicrosoftConnect(query: CallbackParams): Promise<{ kind: 'SIGN_IN'; url: string } | { kind: 'CONNECTED'; connectionId: string; organizationId: string; missing: string[] }> {
    if (!query.state) throw new SentinelConnectError('INVALID_STATE');
    const [attempt] = await this.db.update(oauthStates).set({ consumedAt: new Date() }).where(and(eq(oauthStates.tokenHash, hashOAuthState(query.state)), inArray(oauthStates.provider, [PROVIDER, PROOF_PROVIDER]), isNull(oauthStates.consumedAt))).returning();
    if (!attempt) throw new SentinelConnectError('INVALID_STATE');
    if (attempt.expiresAt.getTime() < Date.now()) throw new SentinelConnectError('STATE_EXPIRED');
    const config = sentinelMicrosoftConfig();
    if (!config) throw new SentinelConnectError('NOT_CONFIGURED');
    const tenantId = attempt.expectedTenantId;
    if (!isTenantId(tenantId)) throw new SentinelConnectError('INVALID_TENANT');

    // The right was checked when starting; it may have been withdrawn since.
    const permissions = await loadEffectivePermissions(this.database, attempt.actorUserId, attempt.organizationId);
    if (!permissions.includes('sentinel.connections.manage')) throw new SentinelConnectError('PERMISSION_DENIED');

    if (attempt.provider === PROVIDER) {
      if (query.error || String(query.admin_consent).toLowerCase() !== 'true') throw new SentinelConnectError('CONSENT_DENIED');
      if (query.tenant !== tenantId) throw new SentinelConnectError('INVALID_TENANT');
      const state = await this.newState(PROOF_PROVIDER, attempt.organizationId, attempt.actorUserId, tenantId);
      return { kind: 'SIGN_IN', url: adminSignInUrl({ clientId: config.clientId, redirectUri: config.redirectUri, tenantId, state, secrets: oidcFlowSecrets(state, AUTH_SECRET) }) };
    }

    const client = this.sync.graph();
    // Without RoleManagement.Read.Directory, or without the consent, nobody can be shown to be an administrator: refused, never assumed.
    const identity = await proveTenantAdmin(client, { tenantId, clientId: config.clientId, redirectUri: config.redirectUri, state: query.state, code: query.code, error: query.error, key: AUTH_SECRET, nowSeconds: Math.floor(Date.now() / 1000) });
    if (!identity.ok) {
      this.logger.warn(`sentinel admin proof refused (org=${attempt.organizationId}, reason=${identity.reason})`);
      throw new SentinelConnectError(identity.code);
    }

    let granted: string[];
    let tenantName: string;
    try {
      // The token's roles tell what the consent really covers.
      granted = await client.grantedPermissions(tenantId);
      tenantName = await client.organizationDisplayName(tenantId);
    } catch (error) {
      throw new SentinelConnectError(error instanceof MicrosoftIntegrationError ? error.code : 'GRAPH_UNAVAILABLE');
    }
    const refusal = permissionRefusal(granted);
    if (refusal) throw new SentinelConnectError(refusal);
    // Said only now, to a proven administrator of this very tenant.
    const [linked] = await this.db.select({ organizationId: sentinelConnections.organizationId }).from(sentinelConnections).where(and(eq(sentinelConnections.tenantId, tenantId), eq(sentinelConnections.status, 'ACTIVE')));
    if (linked) throw new SentinelConnectError(linked.organizationId === attempt.organizationId ? 'ALREADY_CONNECTED' : 'TENANT_ALREADY_LINKED');

    const now = new Date();
    let connectionId: string;
    try {
      const [row] = await this.db.insert(sentinelConnections).values({ organizationId: attempt.organizationId, kind: 'ENTRA', label: tenantName.slice(0, 255), tenantId, grantedPermissions: granted, createdBy: attempt.actorUserId, createdAt: now, updatedAt: now }).returning({ id: sentinelConnections.id });
      connectionId = row.id;
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION || (error as { cause?: { code?: string } }).cause?.code === UNIQUE_VIOLATION) throw new SentinelConnectError('TENANT_ALREADY_LINKED');
      throw error;
    }
    await this.audit.record({ organizationId: attempt.organizationId, actorEmail: 'microsoft-consent', action: 'SENTINEL_CONNECTION_CREATED', resourceType: 'sentinel_connection', resourceId: connectionId, metadata: { tenantId, kind: 'ENTRA', provenAdminObjectId: identity.objectId, missingPermissions: missingPermissions(granted) } });
    return { kind: 'CONNECTED', connectionId, organizationId: attempt.organizationId, missing: missingPermissions(granted) };
  }

  /** Re-reads what the token carries, for the "check permissions" action. Test of connectivity included. */
  async checkMicrosoftConnection(organizationId: string, connectionId: string) {
    const connection = await this.sync.activeConnection(organizationId, connectionId);
    if (connection.kind !== 'ENTRA' || !connection.tenantId) throw new AppException('WRONG_CONNECTION_KIND', 'Cette action ne concerne qu’une connexion Microsoft 365.', HttpStatus.BAD_REQUEST);
    try {
      const granted = await this.sync.graph().grantedPermissions(connection.tenantId);
      await this.db.update(sentinelConnections).set({ grantedPermissions: granted, updatedAt: new Date() }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
      return { reachable: true, granted, missing: missingPermissions(granted), writePermissions: unexpectedPermissions(granted), errorCode: null };
    } catch (error) {
      return { reachable: false, granted: connection.grantedPermissions, missing: [], writePermissions: [], errorCode: error instanceof MicrosoftIntegrationError ? error.code : 'GRAPH_UNAVAILABLE' };
    }
  }

  async createAdConnection(organizationId: string, actor: Actor, label: string) {
    const [{ active }] = await this.db.select({ active: count() }).from(sentinelConnections).where(and(eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.kind, 'AD'), eq(sentinelConnections.status, 'ACTIVE')));
    if (active >= UPLOAD_LIMITS.adConnectionsPerOrganization) throw new AppException('CONNECTION_LIMIT', 'Nombre maximal de domaines connectés atteint pour cette organisation.', HttpStatus.CONFLICT);
    const [row] = await this.db.insert(sentinelConnections).values({ organizationId, kind: 'AD', label: label.trim().slice(0, 255), createdBy: actor.userId }).returning({ id: sentinelConnections.id, label: sentinelConnections.label });
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_CONNECTION_CREATED', resourceType: 'sentinel_connection', resourceId: row.id, metadata: { kind: 'AD' } });
    return row;
  }

  async setAutoSync(organizationId: string, connectionId: string, enabled: boolean, actor: Actor) {
    await this.sync.activeConnection(organizationId, connectionId);
    await this.db.update(sentinelConnections).set({ autoSyncEnabled: enabled, updatedAt: new Date() }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_AUTOSYNC_CHANGED', resourceType: 'sentinel_connection', resourceId: connectionId, metadata: { enabled } });
    return { autoSyncEnabled: enabled };
  }

  /**
   * Disconnecting stops all collection at once: agents lose their secret, live runs end. What was collected stays, explicitly unverifiable, until `purge` erases it.
   * The consent itself lives on the client's side: it is withdrawn in Entra (the interface and the documentation say how), since this application has no way to write there.
   */
  async revoke(organizationId: string, connectionId: string, actor: Actor) {
    const connection = await this.sync.activeConnection(organizationId, connectionId);
    const now = new Date();
    await this.db.update(sentinelAgents).set({ status: 'REVOKED', revokedAt: now, revocationReason: 'CONNECTION_REVOKED', secretEncrypted: null, enrollmentTokenHash: null }).where(and(eq(sentinelAgents.organizationId, organizationId), eq(sentinelAgents.connectionId, connectionId), ne(sentinelAgents.status, 'REVOKED')));
    await this.db.update(sentinelEnrollmentKeys).set({ revokedAt: now }).where(and(eq(sentinelEnrollmentKeys.organizationId, organizationId), eq(sentinelEnrollmentKeys.connectionId, connectionId), isNull(sentinelEnrollmentKeys.revokedAt)));
    const ended = await this.db.update(sentinelSyncRuns).set({ status: 'FAILED', errorCode: 'CONNECTION_REVOKED', finishedAt: now }).where(and(eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.connectionId, connectionId), inArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING']))).returning({ id: sentinelSyncRuns.id });
    // An upload in progress is erased with its run (SEC-06): disconnecting stops the collection, it does not keep its pending inventory.
    if (ended.length > 0) await this.db.delete(sentinelAgentChunks).where(and(eq(sentinelAgentChunks.organizationId, organizationId), inArray(sentinelAgentChunks.runId, ended.map((r) => r.id))));
    await this.db.update(sentinelConnections).set({ status: 'REVOKED', revokedAt: now, syncStatus: 'IDLE', updatedAt: now }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    const open = await this.db.update(sentinelFindings).set({ state: 'NOT_VERIFIABLE', updatedAt: now }).where(and(eq(sentinelFindings.organizationId, organizationId), eq(sentinelFindings.connectionId, connectionId), eq(sentinelFindings.state, 'OPEN'))).returning({ id: sentinelFindings.id });
    if (open.length > 0) await this.db.insert(sentinelFindingEvents).values(open.map((f) => ({ organizationId, findingId: f.id, event: 'NOT_VERIFIABLE', at: now })));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_CONNECTION_REVOKED', resourceType: 'sentinel_connection', resourceId: connectionId, metadata: { kind: connection.kind } });
    await this.analysis.analyse(organizationId);
    return { revoked: true };
  }

  /** Erases everything collected through a revoked connection: identities, privileges, correlations and findings follow by cascade. */
  async purge(organizationId: string, connectionId: string, actor: Actor) {
    const [connection] = await this.db.select({ id: sentinelConnections.id, status: sentinelConnections.status, kind: sentinelConnections.kind }).from(sentinelConnections).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    if (!connection) throw new AppException('CONNECTION_NOT_FOUND', 'Cet environnement n’est pas connecté à votre organisation.', HttpStatus.NOT_FOUND);
    if (connection.status === 'ACTIVE') throw new AppException('CONNECTION_ACTIVE', 'Déconnectez cet environnement avant de supprimer ses données.', HttpStatus.CONFLICT);
    await this.db.delete(sentinelConnections).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_DATA_PURGED', resourceType: 'sentinel_connection', resourceId: connectionId, metadata: { kind: connection.kind } });
    await this.analysis.analyse(organizationId);
    return { purged: true };
  }

  async runs(organizationId: string, connectionId: string, limit = 25) {
    return this.db.select().from(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.connectionId, connectionId))).orderBy(desc(sentinelSyncRuns.createdAt)).limit(Math.min(100, Math.max(1, limit)));
  }

  async revokedConnections(organizationId: string) {
    return this.db.select({ id: sentinelConnections.id, kind: sentinelConnections.kind, label: sentinelConnections.label, revokedAt: sentinelConnections.revokedAt }).from(sentinelConnections).where(and(eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.status, 'REVOKED'))).orderBy(desc(sentinelConnections.revokedAt));
  }

}
