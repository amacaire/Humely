import { createHash, randomBytes } from 'node:crypto';
import { CanActivate, ExecutionContext, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { and, count, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/app-exception';
import { decryptSecret } from '../common/crypto';
import { DatabaseService } from '../db/database.service';
import { organizations, sentinelAgentChunks, sentinelAgents, sentinelConnections, sentinelEnrollmentKeys, sentinelSyncRuns } from '../db/schema';
import { ModulesService } from '../modules/modules.service';
import { AD_PROTOCOL_VERSION, AdPayloadError, parseAgentPublicKey, UPLOAD_LIMITS, uploadRefusal, validateChunk, validateCompletion, verifyEd25519Signature, verifySignature } from './engine/ad-protocol';
import { DEPLOYMENT_LIMITS, type DeploymentMode, enrollmentKeyRefusal, HOSTNAME_PATTERN, MACHINE_ID_PATTERN, type RunAs } from './engine/agent-deployment';
import { SentinelQueueService } from './sentinel-queue.service';
import { SentinelSyncService } from './sentinel-sync.service';

const ENROLLMENT_TTL_MS = 24 * 3_600_000;
/** Failure codes only the processing of a handed-over upload can produce. */
const PROCESSING_FAILURES = new Set(['DOMAIN_MISMATCH', 'INGESTION_FAILED', 'NO_COMPLETION', 'NO_USERS_RECEIVED', 'ANALYSIS_FAILED']);
const SECRET_PURPOSE = 'sentinel-agent';
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export type AgentContext = { agentId: string; organizationId: string; connectionId: string };
export type AgentRequest = { headers: Record<string, string | string[] | undefined>; method: string; originalUrl: string; rawBody?: Buffer; agent?: AgentContext };

const unauthorized = () => new AppException('AGENT_UNAUTHORIZED', 'Requête d’agent refusée.', HttpStatus.UNAUTHORIZED);
/** Said only to whoever proved they hold the agent's key (or a valid token): nobody else learns anything from it. */
const revoked = () => new AppException('AGENT_REVOKED', 'Cet agent a été révoqué.', HttpStatus.UNAUTHORIZED);
const KEY_REFUSAL_MESSAGES = { ENROLLMENT_KEY_REVOKED: 'Ce jeton de déploiement a été révoqué.', ENROLLMENT_KEY_EXPIRED: 'Ce jeton de déploiement a expiré.', ENROLLMENT_KEY_EXHAUSTED: 'Ce jeton de déploiement a déjà servi pour le nombre de machines prévu.' } as const;
export type MachineFacts = { hostname?: string; machineId?: string };
const machineFacts = (machine: MachineFacts = {}) => ({
  hostname: machine.hostname && HOSTNAME_PATTERN.test(machine.hostname) ? machine.hostname.slice(0, 255) : null,
  machineIdHash: machine.machineId && MACHINE_ID_PATTERN.test(machine.machineId) ? machine.machineId : null,
});

@Injectable()
export class SentinelAgentService {
  private readonly logger = new Logger(SentinelAgentService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly sync: SentinelSyncService,
    private readonly queue: SentinelQueueService,
    private readonly modules: ModulesService,
  ) {}

  private get db() {
    return this.database.client;
  }

  /** The token is shown once, here. It is single-use, expires, and only its hash is kept. */
  async issueEnrollment(organizationId: string, connectionId: string, name: string, actor: { userId: string; email: string }) {
    const connection = await this.sync.activeConnection(organizationId, connectionId);
    if (connection.kind !== 'AD') throw new AppException('WRONG_CONNECTION_KIND', 'Un agent ne se rattache qu’à une connexion Active Directory.', HttpStatus.BAD_REQUEST);
    const [{ live }] = await this.db.select({ live: count() }).from(sentinelAgents).where(and(eq(sentinelAgents.organizationId, organizationId), eq(sentinelAgents.connectionId, connectionId), inArray(sentinelAgents.status, ['PENDING', 'ACTIVE'])));
    if (live >= UPLOAD_LIMITS.liveAgentsPerConnection) throw new AppException('AGENT_LIMIT', 'Trop d’agents actifs ou en attente sur cette connexion : révoquez-en un avant d’en enrôler un autre.', HttpStatus.CONFLICT);
    const token = `hse_${randomBytes(32).toString('base64url')}`;
    const expiresAt = new Date(Date.now() + ENROLLMENT_TTL_MS);
    const [agent] = await this.db.insert(sentinelAgents).values({ organizationId, connectionId, name: name.trim().slice(0, 120), enrollmentTokenHash: hashToken(token), enrollmentExpiresAt: expiresAt, createdBy: actor.userId }).returning({ id: sentinelAgents.id });
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_AGENT_ENROLLMENT_ISSUED', resourceType: 'sentinel_agent', resourceId: agent.id, metadata: { connectionId } });
    return { agentId: agent.id, enrollmentToken: token, expiresAt };
  }

  /**
   * A deployment key (agent 1.2.0): up to `maxUses` machines, until it expires or is revoked. The token is shown, or written in the downloaded
   * package, once; only its hash is kept. It never authenticates an agent: each enrollment creates an agent with its own key pair.
   */
  async issueEnrollmentKey(organizationId: string, connectionId: string, input: { label: string; maxUses: number; ttlHours: number; mode: DeploymentMode; runAs: RunAs }, actor: { userId: string; email: string }) {
    const connection = await this.sync.activeConnection(organizationId, connectionId);
    if (connection.kind !== 'AD') throw new AppException('WRONG_CONNECTION_KIND', 'Un agent ne se rattache qu’à une connexion Active Directory.', HttpStatus.BAD_REQUEST);
    const now = new Date();
    const [{ active }] = await this.db.select({ active: count() }).from(sentinelEnrollmentKeys).where(and(eq(sentinelEnrollmentKeys.organizationId, organizationId), eq(sentinelEnrollmentKeys.connectionId, connectionId), isNull(sentinelEnrollmentKeys.revokedAt), gt(sentinelEnrollmentKeys.expiresAt, now), lt(sentinelEnrollmentKeys.usedCount, sentinelEnrollmentKeys.maxUses)));
    if (active >= DEPLOYMENT_LIMITS.activeKeysPerConnection) throw new AppException('ENROLLMENT_KEY_LIMIT', 'Trop de jetons de déploiement actifs sur cette connexion : révoquez ceux qui ne servent plus.', HttpStatus.CONFLICT);
    const token = `hse_${randomBytes(32).toString('base64url')}`;
    const expiresAt = new Date(now.getTime() + input.ttlHours * 3_600_000);
    const [key] = await this.db.insert(sentinelEnrollmentKeys).values({ organizationId, connectionId, label: input.label.trim().slice(0, 120), tokenHash: hashToken(token), maxUses: input.maxUses, expiresAt, deploymentMode: input.mode, settings: { runAs: input.runAs }, createdBy: actor.userId }).returning({ id: sentinelEnrollmentKeys.id });
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_ENROLLMENT_KEY_ISSUED', resourceType: 'sentinel_enrollment_key', resourceId: key.id, metadata: { connectionId, maxUses: input.maxUses, ttlHours: input.ttlHours, mode: input.mode, runAs: input.runAs.mode } });
    const [org] = await this.db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
    return { keyId: key.id, enrollmentToken: token, expiresAt, maxUses: input.maxUses, connectionLabel: connection.label as string, organizationName: org?.name ?? '' };
  }

  async revokeEnrollmentKey(organizationId: string, keyId: string, actor: { email: string }) {
    const [key] = await this.db.update(sentinelEnrollmentKeys).set({ revokedAt: new Date() }).where(and(eq(sentinelEnrollmentKeys.id, keyId), eq(sentinelEnrollmentKeys.organizationId, organizationId), isNull(sentinelEnrollmentKeys.revokedAt))).returning({ id: sentinelEnrollmentKeys.id });
    if (!key) throw new AppException('ENROLLMENT_KEY_NOT_FOUND', 'Jeton de déploiement introuvable ou déjà révoqué.', HttpStatus.NOT_FOUND);
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_ENROLLMENT_KEY_REVOKED', resourceType: 'sentinel_enrollment_key', resourceId: keyId });
    return { revoked: true };
  }

  /** Exchanges the token, once, for the registration of the agent's public key. The organisation and the connection were fixed when the token was issued: nothing in this request can choose them. */
  async enroll(token: string, agentVersion: string, publicKey?: string, machine: MachineFacts = {}) {
    // Protocol 2 (SEC-03): the agent brings its Ed25519 public key; no secret is generated, stored or returned. An agent that brings none is an older
    // version: refused, so that no new shared secret is ever created. Agents already enrolled with one keep working.
    const now = new Date();
    // A wrong or used token is refused as such first. Nothing below consumes it: a refused attempt (no key, locked module) leaves it usable (FUN-13).
    const [pending] = await this.db.select({ organizationId: sentinelAgents.organizationId }).from(sentinelAgents).where(and(eq(sentinelAgents.enrollmentTokenHash, hashToken(token)), eq(sentinelAgents.status, 'PENDING'), gt(sentinelAgents.enrollmentExpiresAt, now)));
    // Not a single-agent token: perhaps a deployment key.
    if (!pending) return this.enrollWithKey(token, agentVersion, publicKey, machine);
    if (!publicKey) throw new AppException('PUBLIC_KEY_REQUIRED', 'Cet agent est trop ancien : installez la version 1.1.0 ou plus, puis enrôlez-le.', HttpStatus.BAD_REQUEST);
    if (!parseAgentPublicKey(publicKey)) throw new AppException('INVALID_PUBLIC_KEY', 'La clé publique de l’agent est illisible.', HttpStatus.BAD_REQUEST);
    await this.modules.assertEnabled(pending.organizationId, 'SENTINEL');
    const [agent] = await this.db.update(sentinelAgents).set({ status: 'ACTIVE', enrollmentTokenHash: null, enrollmentExpiresAt: null, secretEncrypted: null, publicKey, enrolledAt: now, lastSeenAt: now, agentVersion: agentVersion.slice(0, 40), ...machineFacts(machine) })
      .where(and(eq(sentinelAgents.enrollmentTokenHash, hashToken(token)), eq(sentinelAgents.status, 'PENDING'), gt(sentinelAgents.enrollmentExpiresAt, now))).returning({ id: sentinelAgents.id, organizationId: sentinelAgents.organizationId, connectionId: sentinelAgents.connectionId });
    if (!agent) throw unauthorized();
    await this.audit.record({ organizationId: agent.organizationId, actorEmail: `agent:${agent.id}`, action: 'SENTINEL_AGENT_ENROLLED', resourceType: 'sentinel_agent', resourceId: agent.id, metadata: { agentVersion: agentVersion.slice(0, 40) } });
    return { agentId: agent.id, protocolVersion: AD_PROTOCOL_VERSION };
  }

  /**
   * Deployment-key enrollment, in one transaction with the key's row locked: two machines enrolling at the same instant cannot both take the last use.
   * A machine that already has a live agent on this connection (same MachineGuid hash: a reinstallation) has that agent replaced, not duplicated.
   * A refused attempt (no key, unreadable key, locked module, limit reached) spends nothing.
   */
  private async enrollWithKey(token: string, agentVersion: string, publicKey: string | undefined, machine: MachineFacts) {
    const now = new Date();
    const facts = machineFacts(machine);
    const outcome = await this.db.transaction(async (tx) => {
      const [key] = await tx.select().from(sentinelEnrollmentKeys).where(eq(sentinelEnrollmentKeys.tokenHash, hashToken(token))).for('update');
      if (!key) throw unauthorized();
      const refusal = enrollmentKeyRefusal(key, now);
      if (refusal) throw new AppException(refusal, KEY_REFUSAL_MESSAGES[refusal], HttpStatus.UNAUTHORIZED);
      const [connection] = await tx.select({ status: sentinelConnections.status, kind: sentinelConnections.kind }).from(sentinelConnections).where(and(eq(sentinelConnections.id, key.connectionId), eq(sentinelConnections.organizationId, key.organizationId)));
      if (!connection || connection.status !== 'ACTIVE' || connection.kind !== 'AD') throw new AppException('ENROLLMENT_KEY_REVOKED', KEY_REFUSAL_MESSAGES.ENROLLMENT_KEY_REVOKED, HttpStatus.UNAUTHORIZED);
      if (!publicKey) throw new AppException('PUBLIC_KEY_REQUIRED', 'Cet agent est trop ancien : installez la version 1.1.0 ou plus, puis enrôlez-le.', HttpStatus.BAD_REQUEST);
      if (!parseAgentPublicKey(publicKey)) throw new AppException('INVALID_PUBLIC_KEY', 'La clé publique de l’agent est illisible.', HttpStatus.BAD_REQUEST);
      await this.modules.assertEnabled(key.organizationId, 'SENTINEL');
      const replaced = facts.machineIdHash
        ? await tx.update(sentinelAgents).set({ status: 'REVOKED', revokedAt: now, revocationReason: 'REPLACED', secretEncrypted: null })
          .where(and(eq(sentinelAgents.organizationId, key.organizationId), eq(sentinelAgents.connectionId, key.connectionId), eq(sentinelAgents.machineIdHash, facts.machineIdHash), eq(sentinelAgents.status, 'ACTIVE'))).returning({ id: sentinelAgents.id })
        : [];
      const [{ live }] = await tx.select({ live: count() }).from(sentinelAgents).where(and(eq(sentinelAgents.organizationId, key.organizationId), eq(sentinelAgents.connectionId, key.connectionId), inArray(sentinelAgents.status, ['PENDING', 'ACTIVE'])));
      if (live >= UPLOAD_LIMITS.liveAgentsPerConnection) throw new AppException('AGENT_LIMIT', 'Trop d’agents actifs ou en attente sur cette connexion : révoquez-en un avant d’en enrôler un autre.', HttpStatus.CONFLICT);
      const [agent] = await tx.insert(sentinelAgents).values({
        organizationId: key.organizationId, connectionId: key.connectionId, name: (facts.hostname ?? key.label).slice(0, 120), status: 'ACTIVE', publicKey, enrolledAt: now, lastSeenAt: now,
        agentVersion: agentVersion.slice(0, 40), createdBy: key.createdBy, enrollmentKeyId: key.id, ...facts,
      }).returning({ id: sentinelAgents.id, organizationId: sentinelAgents.organizationId, connectionId: sentinelAgents.connectionId });
      await tx.update(sentinelEnrollmentKeys).set({ usedCount: sql`${sentinelEnrollmentKeys.usedCount} + 1`, lastUsedAt: now }).where(eq(sentinelEnrollmentKeys.id, key.id));
      return { agent, keyId: key.id, replaced: replaced.map((r) => r.id) };
    });
    const { agent, keyId, replaced } = outcome;
    for (const previous of replaced) {
      await this.audit.record({ organizationId: agent.organizationId, actorEmail: `agent:${agent.id}`, action: 'SENTINEL_AGENT_REVOKED', resourceType: 'sentinel_agent', resourceId: previous, metadata: { reason: 'REPLACED', by: agent.id } });
      await this.endLiveRun(agent.organizationId, previous, agent.connectionId, 'AGENT_REVOKED');
    }
    await this.audit.record({ organizationId: agent.organizationId, actorEmail: `agent:${agent.id}`, action: 'SENTINEL_AGENT_ENROLLED', resourceType: 'sentinel_agent', resourceId: agent.id, metadata: { agentVersion: agentVersion.slice(0, 40), enrollmentKeyId: keyId, hostname: facts.hostname, replaced } });
    return { agentId: agent.id, protocolVersion: AD_PROTOCOL_VERSION };
  }

  private async endLiveRun(organizationId: string, agentId: string, connectionId: string, code: string) {
    const [live] = await this.db.select({ id: sentinelSyncRuns.id }).from(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.agentId, agentId), eq(sentinelSyncRuns.status, 'RUNNING')));
    if (live) await this.sync.failAgentRun(organizationId, live.id, connectionId, code);
  }

  /** Key rotation, requested with a request signed by the CURRENT key (or the protocol 1 secret, which this retires). */
  async rotateKey(agent: AgentContext, publicKey: string) {
    if (!parseAgentPublicKey(publicKey)) throw new AppException('INVALID_PUBLIC_KEY', 'La clé publique de l’agent est illisible.', HttpStatus.BAD_REQUEST);
    const [current] = await this.db.select({ publicKey: sentinelAgents.publicKey }).from(sentinelAgents).where(and(eq(sentinelAgents.id, agent.agentId), eq(sentinelAgents.organizationId, agent.organizationId)));
    if (current?.publicKey === publicKey) return { rotated: false };
    const [{ live }] = await this.db.select({ live: count() }).from(sentinelAgents).where(eq(sentinelAgents.publicKey, publicKey));
    if (live > 0) throw new AppException('INVALID_PUBLIC_KEY', 'Cette clé publique est déjà utilisée.', HttpStatus.BAD_REQUEST);
    await this.db.update(sentinelAgents).set({ publicKey, secretEncrypted: null, keyRotatedAt: new Date() }).where(and(eq(sentinelAgents.id, agent.agentId), eq(sentinelAgents.organizationId, agent.organizationId), eq(sentinelAgents.status, 'ACTIVE')));
    await this.audit.record({ organizationId: agent.organizationId, actorEmail: `agent:${agent.agentId}`, action: 'SENTINEL_AGENT_KEY_ROTATED', resourceType: 'sentinel_agent', resourceId: agent.agentId, metadata: { fromProtocol: current?.publicKey ? 2 : 1 } });
    return { rotated: true };
  }

  /** Uninstall: the agent ends its own identity. */
  async deregister(agent: AgentContext) {
    await this.db.update(sentinelAgents).set({ status: 'REVOKED', revokedAt: new Date(), revocationReason: 'UNINSTALLED', secretEncrypted: null }).where(and(eq(sentinelAgents.id, agent.agentId), eq(sentinelAgents.organizationId, agent.organizationId)));
    await this.audit.record({ organizationId: agent.organizationId, actorEmail: `agent:${agent.agentId}`, action: 'SENTINEL_AGENT_REVOKED', resourceType: 'sentinel_agent', resourceId: agent.agentId, metadata: { reason: 'UNINSTALLED' } });
    await this.endLiveRun(agent.organizationId, agent.agentId, agent.connectionId, 'AGENT_REVOKED');
    return { deregistered: true };
  }

  async revokeAgent(organizationId: string, agentId: string, actor: { email: string }) {
    const [agent] = await this.db.update(sentinelAgents).set({ status: 'REVOKED', revokedAt: new Date(), revocationReason: 'ADMIN', secretEncrypted: null, enrollmentTokenHash: null, enrollmentExpiresAt: null }).where(and(eq(sentinelAgents.id, agentId), eq(sentinelAgents.organizationId, organizationId))).returning({ id: sentinelAgents.id, connectionId: sentinelAgents.connectionId });
    if (!agent) throw new AppException('AGENT_NOT_FOUND', 'Agent introuvable.', HttpStatus.NOT_FOUND);
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_AGENT_REVOKED', resourceType: 'sentinel_agent', resourceId: agentId });
    await this.endLiveRun(organizationId, agentId, agent.connectionId, 'AGENT_REVOKED');
    return { revoked: true };
  }

  /**
   * Everything a signed request must satisfy, in one place: a known active agent on an active connection, an intact signature over this method, path, time and body, and a timestamp strictly
   * after the last accepted one, which is what stops a replay. The update is atomic, so two simultaneous replays cannot both pass.
   */
  async authenticate(request: AgentRequest): Promise<AgentContext> {
    const header = (name: string) => {
      const value = request.headers[name];
      return typeof value === 'string' ? value : '';
    };
    const agentId = header('x-humely-agent-id');
    const timestamp = header('x-humely-timestamp');
    const signature = header('x-humely-signature');
    if (!/^[0-9a-f-]{36}$/i.test(agentId)) throw unauthorized();
    const [agent] = await this.db.select({ id: sentinelAgents.id, organizationId: sentinelAgents.organizationId, connectionId: sentinelAgents.connectionId, secret: sentinelAgents.secretEncrypted, publicKey: sentinelAgents.publicKey, status: sentinelAgents.status, connectionStatus: sentinelConnections.status })
      .from(sentinelAgents).innerJoin(sentinelConnections, and(eq(sentinelConnections.id, sentinelAgents.connectionId), eq(sentinelConnections.organizationId, sentinelAgents.organizationId))).where(eq(sentinelAgents.id, agentId));
    if (!agent || (!agent.publicKey && !agent.secret)) throw unauthorized();
    const signed = { method: request.method, path: request.originalUrl, timestamp, signature, rawBody: request.rawBody ?? Buffer.alloc(0), now: Date.now() };
    // Protocol 2 (Ed25519, public key only) when the agent has one; protocol 1 (HMAC with the stored secret) for an agent enrolled before, until re-enrolled.
    const verifyAt = (now: number) => (agent.publicKey ? verifyEd25519Signature({ ...signed, now, publicKey: agent.publicKey }) : verifySignature({ ...signed, now, secret: decryptSecret(agent.secret as string, SECRET_PURPOSE) }));
    const check = verifyAt(signed.now);
    if (!check.ok) {
      // A genuine signature with a timestamp out of the window is a clock problem on the machine: say so, the administrator can fix it.
      if (check.code === 'EXPIRED' && /^[0-9]{10,16}$/.test(timestamp) && verifyAt(Number(timestamp)).ok && agent.status === 'ACTIVE') throw new AppException('AGENT_CLOCK_SKEW', 'L’horloge de la machine de l’agent est décalée.', HttpStatus.UNAUTHORIZED, { serverTime: new Date().toISOString() });
      throw unauthorized();
    }
    if (agent.status !== 'ACTIVE' || agent.connectionStatus !== 'ACTIVE') throw revoked();
    const [accepted] = await this.db.update(sentinelAgents).set({ lastRequestTs: timestamp, lastSeenAt: new Date() })
      .where(and(eq(sentinelAgents.id, agent.id), eq(sentinelAgents.status, 'ACTIVE'), or(isNull(sentinelAgents.lastRequestTs), lt(sql`${sentinelAgents.lastRequestTs}::bigint`, sql`${timestamp}::bigint`)))).returning({ id: sentinelAgents.id });
    if (!accepted) throw unauthorized();
    await this.modules.assertEnabled(agent.organizationId, 'SENTINEL');
    return { agentId: agent.id, organizationId: agent.organizationId, connectionId: agent.connectionId };
  }

  /**
   * The acknowledgement carries one fact about the connection: when it last received a successful collection, from any of its agents. Agents 1.2.0 use
   * it to avoid reading the same domain twice a day; it can only postpone a collection, never order one.
   */
  async heartbeat(agent: AgentContext, body: { agentVersion?: string; lastError?: string | null }) {
    await this.db.update(sentinelAgents).set({ agentVersion: body.agentVersion?.slice(0, 40), health: { lastError: body.lastError?.slice(0, 60) ?? null, at: new Date().toISOString() } }).where(and(eq(sentinelAgents.id, agent.agentId), eq(sentinelAgents.organizationId, agent.organizationId)));
    const [connection] = await this.db.select({ lastSuccessAt: sentinelConnections.lastSuccessAt }).from(sentinelConnections).where(and(eq(sentinelConnections.id, agent.connectionId), eq(sentinelConnections.organizationId, agent.organizationId)));
    return { ok: true, protocolVersion: AD_PROTOCOL_VERSION, connection: { lastSuccessAt: connection?.lastSuccessAt ?? null } };
  }

  /**
   * FUN-11: an agent works one collection at a time. If it opens a run while its own previous one is still open and nothing has been handed over yet
   * (the answer to the previous opening was lost, or the agent restarted), that previous run is abandoned, said so, and a new one is opened, instead of a
   * 409 that would block it for half an hour. A run already handed over (being processed) still refuses a new one.
   */
  async startRun(agent: AgentContext) {
    const [previous] = await this.db.select({ id: sentinelSyncRuns.id }).from(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.organizationId, agent.organizationId), eq(sentinelSyncRuns.connectionId, agent.connectionId), eq(sentinelSyncRuns.agentId, agent.agentId), eq(sentinelSyncRuns.status, 'RUNNING'), isNull(sentinelSyncRuns.stage)));
    if (previous) await this.sync.failAgentRun(agent.organizationId, previous.id, agent.connectionId, 'AGENT_RESTARTED');
    const run = await this.sync.createRun(agent.organizationId, agent.connectionId, 'AGENT', null, agent.agentId, 'RUNNING');
    return { runId: run.id };
  }

  /** The run must be this agent's, on its connection, in its organisation, and still open. */
  private async openRun(agent: AgentContext, runId: string) {
    const [run] = await this.db.select().from(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, agent.organizationId), eq(sentinelSyncRuns.connectionId, agent.connectionId), eq(sentinelSyncRuns.agentId, agent.agentId), eq(sentinelSyncRuns.status, 'RUNNING'), isNull(sentinelSyncRuns.stage)));
    if (!run) throw new AppException('RUN_NOT_FOUND', 'Cette collecte n’existe pas ou n’est plus ouverte.', HttpStatus.NOT_FOUND);
    return run;
  }

  async addChunk(agent: AgentContext, runId: string, body: unknown) {
    await this.openRun(agent, runId);
    const chunk = this.parse(() => validateChunk(body));
    // SEC-04: what is pending for this run and this organisation, the chunk this one would replace excluded, must leave room for it.
    const chunkBytes = Buffer.byteLength(JSON.stringify(chunk));
    const [pending] = await this.db.execute<{ run_bytes: string; org_bytes: string }>(sql`select coalesce(sum(bytes) filter (where run_id = ${runId} and seq <> ${chunk.seq}), 0) as run_bytes, coalesce(sum(bytes) filter (where not (run_id = ${runId} and seq = ${chunk.seq})), 0) as org_bytes from sentinel_agent_chunks where organization_id = ${agent.organizationId}`);
    const refusal = uploadRefusal({ chunkBytes, runBytes: Number(pending?.run_bytes ?? 0), organizationBytes: Number(pending?.org_bytes ?? 0) });
    if (refusal) {
      this.logger.warn(`sentinel agent upload refused (org=${agent.organizationId}, run=${runId}): ${refusal}`);
      throw new AppException(refusal, 'Volume d’envoi dépassé pour cette collecte.', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    // A retried chunk replaces itself: the upload is idempotent per sequence number.
    await this.db.insert(sentinelAgentChunks).values({ organizationId: agent.organizationId, runId, seq: chunk.seq, payload: chunk, bytes: chunkBytes }).onConflictDoUpdate({ target: [sentinelAgentChunks.runId, sentinelAgentChunks.seq], set: { payload: chunk, bytes: chunkBytes } });
    // A sign of life: a run receiving chunks is not timed out, however long the upload (FUN-04).
    await this.db.update(sentinelSyncRuns).set({ lastActivityAt: new Date() }).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, agent.organizationId)));
    return { accepted: chunk.seq };
  }

  /**
   * FUN-11: idempotent. A completion repeated because its answer was lost finds the run already handed over and is acknowledged again, instead of a 404
   * that the agent would report as a refused upload. A run ended without ever being handed over (timed out, failed, revoked) is still refused.
   */
  async completeRun(agent: AgentContext, runId: string, body: unknown) {
    const [run] = await this.db.select().from(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, agent.organizationId), eq(sentinelSyncRuns.connectionId, agent.connectionId), eq(sentinelSyncRuns.agentId, agent.agentId)));
    if (!run) throw new AppException('RUN_NOT_FOUND', 'Cette collecte n’existe pas ou n’est plus ouverte.', HttpStatus.NOT_FOUND);
    // Handed over: being processed, or ended by the processing (a success, or a failure only the processing can produce). finish() rewrites counts, so
    // the outcome is what tells, not the stored completion.
    const handedOver = (run.status === 'RUNNING' && run.stage !== null) || run.status === 'SUCCEEDED' || run.status === 'PARTIAL'
      || (run.status === 'FAILED' && PROCESSING_FAILURES.has(run.errorCode ?? '')) || Boolean((run.counts as { completion?: unknown } | null)?.completion);
    if (handedOver) return { accepted: true, alreadyReceived: true };
    if (run.status !== 'RUNNING') throw new AppException('RUN_NOT_FOUND', 'Cette collecte n’existe pas ou n’est plus ouverte.', HttpStatus.NOT_FOUND);
    const completion = this.parse(() => validateCompletion(body));
    const [received] = await this.db.update(sentinelSyncRuns).set({ stage: 'RECEIVED', counts: { ...(run.counts as object), completion }, lastActivityAt: new Date() })
      .where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, agent.organizationId), eq(sentinelSyncRuns.status, 'RUNNING'), isNull(sentinelSyncRuns.stage))).returning({ id: sentinelSyncRuns.id });
    if (!received) return { accepted: true, alreadyReceived: true };
    this.queue.enqueue({ kind: 'AGENT_RUN', organizationId: agent.organizationId, runId });
    return { accepted: true };
  }

  async failRun(agent: AgentContext, runId: string, errorCode: string) {
    await this.openRun(agent, runId);
    await this.sync.failAgentRun(agent.organizationId, runId, agent.connectionId, /^[A-Z_]{1,60}$/.test(errorCode) ? errorCode : 'AGENT_REPORTED_FAILURE');
    return { recorded: true };
  }

  private parse<T>(validate: () => T): T {
    try {
      return validate();
    } catch (error) {
      if (error instanceof AdPayloadError) {
        this.logger.warn(`sentinel agent payload refused: ${error.code}`);
        throw new AppException('INVALID_PAYLOAD', error.code, HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
  }
}

@Injectable()
export class SentinelAgentGuard implements CanActivate {
  constructor(private readonly agents: SentinelAgentService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AgentRequest>();
    request.agent = await this.agents.authenticate(request);
    return true;
  }
}
