import { HttpStatus, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lt, ne } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { loadEffectivePermissions } from '../auth/permissions.guard';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { oauthStates, sentinelAgents, sentinelConnections, sentinelFindingEvents, sentinelFindings, sentinelSyncRuns } from '../db/schema';
import { MicrosoftIntegrationError } from '../integrations/microsoft/microsoft-errors';
import { adminConsentUrl, hashOAuthState, isTenantId, newOAuthState } from '../integrations/microsoft/microsoft-oauth';
import { missingPermissions, REQUIRED_GRAPH_PERMISSIONS, writePermissions } from './engine/entra-normalize';
import { SentinelAnalysisService } from './sentinel-analysis.service';
import { SentinelSyncService } from './sentinel-sync.service';
import { sentinelMicrosoftConfig } from './sentinel.config';

const PROVIDER = 'SENTINEL_ENTRA';
const STATE_TTL_MS = 10 * 60_000;
const UNIQUE_VIOLATION = '23505';

type Actor = { userId: string; email: string };

export class SentinelConnectError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Connections of one organisation. Each method takes the organisation from the session (or the single-use state), and nothing returned ever contains a secret. */
@Injectable()
export class SentinelConnectionsService {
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
    const agents = await this.db.select({ id: sentinelAgents.id, connectionId: sentinelAgents.connectionId, name: sentinelAgents.name, status: sentinelAgents.status, enrolledAt: sentinelAgents.enrolledAt, enrollmentExpiresAt: sentinelAgents.enrollmentExpiresAt, lastSeenAt: sentinelAgents.lastSeenAt, agentVersion: sentinelAgents.agentVersion, health: sentinelAgents.health, revokedAt: sentinelAgents.revokedAt }).from(sentinelAgents).where(eq(sentinelAgents.organizationId, organizationId)).orderBy(desc(sentinelAgents.createdAt));
    return {
      microsoftConfigured: sentinelMicrosoftConfig() !== null,
      requiredPermissions: REQUIRED_GRAPH_PERMISSIONS,
      connections: rows.map((row) => ({
        id: row.id, kind: row.kind, label: row.label, status: row.status, tenantId: row.tenantId, domainName: row.domainName,
        grantedPermissions: row.grantedPermissions, missingPermissions: row.kind === 'ENTRA' ? missingPermissions(row.grantedPermissions as string[]) : [],
        coverage: row.coverage, posture: row.kind === 'AD' ? row.posture : undefined,
        syncStatus: row.syncStatus, syncStartedAt: row.syncStartedAt, lastRunAt: row.lastRunAt, lastRunStatus: row.lastRunStatus, lastErrorCode: row.lastErrorCode, lastSuccessAt: row.lastSuccessAt, baselineAt: row.baselineAt, autoSyncEnabled: row.autoSyncEnabled, createdAt: row.createdAt,
        agents: agents.filter((agent) => agent.connectionId === row.id),
      })),
    };
  }

  /** Step 1 of the consent: a random, expiring, single-use state tied to this organisation, this admin and the tenant typed. */
  async beginMicrosoftConnect(organizationId: string, actor: Actor, tenantId: string) {
    const config = sentinelMicrosoftConfig();
    if (!config) throw new AppException('NOT_CONFIGURED', 'La connexion Microsoft 365 de Sentinel n’est pas activée sur ce serveur.', HttpStatus.SERVICE_UNAVAILABLE);
    if (!isTenantId(tenantId)) throw new AppException('INVALID_TENANT', 'L’identifiant de l’annuaire n’a pas le bon format.', HttpStatus.BAD_REQUEST);
    await this.assertCanLink(organizationId, tenantId);
    const state = newOAuthState();
    await this.db.insert(oauthStates).values({ tokenHash: hashOAuthState(state), organizationId, actorUserId: actor.userId, provider: PROVIDER, expectedTenantId: tenantId, returnTo: '/sentinel/connections', expiresAt: new Date(Date.now() + STATE_TTL_MS) });
    await this.db.delete(oauthStates).where(and(eq(oauthStates.organizationId, organizationId), lt(oauthStates.expiresAt, new Date())));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_CONNECTION_STARTED', resourceType: 'sentinel_connection', metadata: { tenantId, kind: 'ENTRA' } });
    return { authorizationUrl: adminConsentUrl(config, state, tenantId) };
  }

  private async assertCanLink(organizationId: string, tenantId: string) {
    const [existing] = await this.db.select({ organizationId: sentinelConnections.organizationId }).from(sentinelConnections).where(and(eq(sentinelConnections.tenantId, tenantId), eq(sentinelConnections.status, 'ACTIVE')));
    if (!existing) return;
    if (existing.organizationId === organizationId) throw new AppException('ALREADY_CONNECTED', 'Cet annuaire est déjà connecté à Sentinel.', HttpStatus.CONFLICT);
    throw new AppException('TENANT_ALREADY_LINKED', 'Cet annuaire est déjà relié à une autre organisation Humely.', HttpStatus.CONFLICT);
  }

  /** Step 2, from the browser redirect: no session, the state alone identifies the attempt. Consumed atomically, so a replay fails. */
  async completeMicrosoftConnect(query: { state?: string; tenant?: string; admin_consent?: string; error?: string }): Promise<{ connectionId: string; organizationId: string; missing: string[] }> {
    if (!query.state) throw new SentinelConnectError('INVALID_STATE');
    const [attempt] = await this.db.update(oauthStates).set({ consumedAt: new Date() }).where(and(eq(oauthStates.tokenHash, hashOAuthState(query.state)), eq(oauthStates.provider, PROVIDER), isNull(oauthStates.consumedAt))).returning();
    if (!attempt) throw new SentinelConnectError('INVALID_STATE');
    if (attempt.expiresAt.getTime() < Date.now()) throw new SentinelConnectError('STATE_EXPIRED');
    if (query.error || String(query.admin_consent).toLowerCase() !== 'true') throw new SentinelConnectError('CONSENT_DENIED');
    if (!isTenantId(query.tenant) || query.tenant !== attempt.expectedTenantId) throw new SentinelConnectError('INVALID_TENANT');

    // The right was checked when starting; it may have been withdrawn since.
    const permissions = await loadEffectivePermissions(this.database, attempt.actorUserId, attempt.organizationId);
    if (!permissions.includes('sentinel.connections.manage')) throw new SentinelConnectError('PERMISSION_DENIED');

    const client = this.sync.graph();
    let granted: string[];
    let tenantName: string;
    try {
      // Getting a token and reading the tenant's name proves the consent exists. The token's roles tell what it really covers.
      granted = await client.grantedPermissions(query.tenant);
      tenantName = await client.organizationDisplayName(query.tenant);
    } catch (error) {
      throw new SentinelConnectError(error instanceof MicrosoftIntegrationError ? error.code : 'GRAPH_UNAVAILABLE');
    }
    if (writePermissions(granted).length > 0) throw new SentinelConnectError('WRITE_PERMISSION_PRESENT');

    const now = new Date();
    let connectionId: string;
    try {
      const [row] = await this.db.insert(sentinelConnections).values({ organizationId: attempt.organizationId, kind: 'ENTRA', label: tenantName.slice(0, 255), tenantId: query.tenant, grantedPermissions: granted, createdBy: attempt.actorUserId, createdAt: now, updatedAt: now }).returning({ id: sentinelConnections.id });
      connectionId = row.id;
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION || (error as { cause?: { code?: string } }).cause?.code === UNIQUE_VIOLATION) throw new SentinelConnectError('TENANT_ALREADY_LINKED');
      throw error;
    }
    await this.audit.record({ organizationId: attempt.organizationId, actorEmail: 'microsoft-consent', action: 'SENTINEL_CONNECTION_CREATED', resourceType: 'sentinel_connection', resourceId: connectionId, metadata: { tenantId: query.tenant, kind: 'ENTRA', missingPermissions: missingPermissions(granted) } });
    return { connectionId, organizationId: attempt.organizationId, missing: missingPermissions(granted) };
  }

  /** Re-reads what the token carries, for the "check permissions" action. Test of connectivity included. */
  async checkMicrosoftConnection(organizationId: string, connectionId: string) {
    const connection = await this.sync.activeConnection(organizationId, connectionId);
    if (connection.kind !== 'ENTRA' || !connection.tenantId) throw new AppException('WRONG_CONNECTION_KIND', 'Cette action ne concerne qu’une connexion Microsoft 365.', HttpStatus.BAD_REQUEST);
    try {
      const granted = await this.sync.graph().grantedPermissions(connection.tenantId);
      await this.db.update(sentinelConnections).set({ grantedPermissions: granted, updatedAt: new Date() }).where(and(eq(sentinelConnections.id, connectionId), eq(sentinelConnections.organizationId, organizationId)));
      return { reachable: true, granted, missing: missingPermissions(granted), writePermissions: writePermissions(granted), errorCode: null };
    } catch (error) {
      return { reachable: false, granted: connection.grantedPermissions, missing: [], writePermissions: [], errorCode: error instanceof MicrosoftIntegrationError ? error.code : 'GRAPH_UNAVAILABLE' };
    }
  }

  async createAdConnection(organizationId: string, actor: Actor, label: string) {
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
    await this.db.update(sentinelAgents).set({ status: 'REVOKED', revokedAt: now, secretEncrypted: null, enrollmentTokenHash: null }).where(and(eq(sentinelAgents.organizationId, organizationId), eq(sentinelAgents.connectionId, connectionId)));
    await this.db.update(sentinelSyncRuns).set({ status: 'FAILED', errorCode: 'CONNECTION_REVOKED', finishedAt: now }).where(and(eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.connectionId, connectionId), inArray(sentinelSyncRuns.status, ['QUEUED', 'RUNNING'])));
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
