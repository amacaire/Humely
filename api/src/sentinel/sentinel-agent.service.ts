import { createHash, randomBytes } from 'node:crypto';
import { CanActivate, ExecutionContext, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/app-exception';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { DatabaseService } from '../db/database.service';
import { sentinelAgentChunks, sentinelAgents, sentinelConnections, sentinelSyncRuns } from '../db/schema';
import { ModulesService } from '../modules/modules.service';
import { AD_PROTOCOL_VERSION, AdPayloadError, validateChunk, validateCompletion, verifySignature } from './engine/ad-protocol';
import { SentinelQueueService } from './sentinel-queue.service';
import { SentinelSyncService } from './sentinel-sync.service';

const ENROLLMENT_TTL_MS = 24 * 3_600_000;
const SECRET_PURPOSE = 'sentinel-agent';
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export type AgentContext = { agentId: string; organizationId: string; connectionId: string };
export type AgentRequest = { headers: Record<string, string | string[] | undefined>; method: string; originalUrl: string; rawBody?: Buffer; agent?: AgentContext };

const unauthorized = () => new AppException('AGENT_UNAUTHORIZED', 'Requête d’agent refusée.', HttpStatus.UNAUTHORIZED);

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
    const token = `hse_${randomBytes(32).toString('base64url')}`;
    const expiresAt = new Date(Date.now() + ENROLLMENT_TTL_MS);
    const [agent] = await this.db.insert(sentinelAgents).values({ organizationId, connectionId, name: name.trim().slice(0, 120), enrollmentTokenHash: hashToken(token), enrollmentExpiresAt: expiresAt, createdBy: actor.userId }).returning({ id: sentinelAgents.id });
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_AGENT_ENROLLMENT_ISSUED', resourceType: 'sentinel_agent', resourceId: agent.id, metadata: { connectionId } });
    return { agentId: agent.id, enrollmentToken: token, expiresAt };
  }

  /** Exchanges the token for the agent's own secret, once. The organisation and the connection were fixed when the token was issued: nothing in this request can choose them. */
  async enroll(token: string, agentVersion: string) {
    const secret = randomBytes(32).toString('base64url');
    const now = new Date();
    const [agent] = await this.db.update(sentinelAgents).set({ status: 'ACTIVE', enrollmentTokenHash: null, enrollmentExpiresAt: null, secretEncrypted: encryptSecret(secret, SECRET_PURPOSE), enrolledAt: now, lastSeenAt: now, agentVersion: agentVersion.slice(0, 40) })
      .where(and(eq(sentinelAgents.enrollmentTokenHash, hashToken(token)), eq(sentinelAgents.status, 'PENDING'), gt(sentinelAgents.enrollmentExpiresAt, now))).returning({ id: sentinelAgents.id, organizationId: sentinelAgents.organizationId, connectionId: sentinelAgents.connectionId });
    if (!agent) throw unauthorized();
    await this.modules.assertEnabled(agent.organizationId, 'SENTINEL');
    await this.audit.record({ organizationId: agent.organizationId, actorEmail: `agent:${agent.id}`, action: 'SENTINEL_AGENT_ENROLLED', resourceType: 'sentinel_agent', resourceId: agent.id, metadata: { agentVersion: agentVersion.slice(0, 40) } });
    return { agentId: agent.id, secret, protocolVersion: AD_PROTOCOL_VERSION };
  }

  async revokeAgent(organizationId: string, agentId: string, actor: { email: string }) {
    const [agent] = await this.db.update(sentinelAgents).set({ status: 'REVOKED', revokedAt: new Date(), secretEncrypted: null, enrollmentTokenHash: null, enrollmentExpiresAt: null }).where(and(eq(sentinelAgents.id, agentId), eq(sentinelAgents.organizationId, organizationId))).returning({ id: sentinelAgents.id, connectionId: sentinelAgents.connectionId });
    if (!agent) throw new AppException('AGENT_NOT_FOUND', 'Agent introuvable.', HttpStatus.NOT_FOUND);
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'SENTINEL_AGENT_REVOKED', resourceType: 'sentinel_agent', resourceId: agentId });
    const [live] = await this.db.select({ id: sentinelSyncRuns.id }).from(sentinelSyncRuns).where(and(eq(sentinelSyncRuns.organizationId, organizationId), eq(sentinelSyncRuns.agentId, agentId), eq(sentinelSyncRuns.status, 'RUNNING')));
    if (live) await this.sync.failAgentRun(organizationId, live.id, agent.connectionId, 'AGENT_REVOKED');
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
    const [agent] = await this.db.select({ id: sentinelAgents.id, organizationId: sentinelAgents.organizationId, connectionId: sentinelAgents.connectionId, secret: sentinelAgents.secretEncrypted, status: sentinelAgents.status, connectionStatus: sentinelConnections.status })
      .from(sentinelAgents).innerJoin(sentinelConnections, and(eq(sentinelConnections.id, sentinelAgents.connectionId), eq(sentinelConnections.organizationId, sentinelAgents.organizationId))).where(eq(sentinelAgents.id, agentId));
    if (!agent || agent.status !== 'ACTIVE' || agent.connectionStatus !== 'ACTIVE' || !agent.secret) throw unauthorized();
    const check = verifySignature({ secret: decryptSecret(agent.secret, SECRET_PURPOSE), method: request.method, path: request.originalUrl, timestamp, signature, rawBody: request.rawBody ?? Buffer.alloc(0), now: Date.now() });
    if (!check.ok) throw unauthorized();
    const [accepted] = await this.db.update(sentinelAgents).set({ lastRequestTs: timestamp, lastSeenAt: new Date() })
      .where(and(eq(sentinelAgents.id, agent.id), eq(sentinelAgents.status, 'ACTIVE'), or(isNull(sentinelAgents.lastRequestTs), lt(sql`${sentinelAgents.lastRequestTs}::bigint`, sql`${timestamp}::bigint`)))).returning({ id: sentinelAgents.id });
    if (!accepted) throw unauthorized();
    await this.modules.assertEnabled(agent.organizationId, 'SENTINEL');
    return { agentId: agent.id, organizationId: agent.organizationId, connectionId: agent.connectionId };
  }

  async heartbeat(agent: AgentContext, body: { agentVersion?: string; lastError?: string | null }) {
    await this.db.update(sentinelAgents).set({ agentVersion: body.agentVersion?.slice(0, 40), health: { lastError: body.lastError?.slice(0, 60) ?? null, at: new Date().toISOString() } }).where(and(eq(sentinelAgents.id, agent.agentId), eq(sentinelAgents.organizationId, agent.organizationId)));
    return { ok: true, protocolVersion: AD_PROTOCOL_VERSION };
  }

  async startRun(agent: AgentContext) {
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
    // A retried chunk replaces itself: the upload is idempotent per sequence number.
    await this.db.insert(sentinelAgentChunks).values({ organizationId: agent.organizationId, runId, seq: chunk.seq, payload: chunk }).onConflictDoUpdate({ target: [sentinelAgentChunks.runId, sentinelAgentChunks.seq], set: { payload: chunk } });
    return { accepted: chunk.seq };
  }

  async completeRun(agent: AgentContext, runId: string, body: unknown) {
    const run = await this.openRun(agent, runId);
    const completion = this.parse(() => validateCompletion(body));
    await this.db.update(sentinelSyncRuns).set({ stage: 'RECEIVED', counts: { ...(run.counts as object), completion } }).where(and(eq(sentinelSyncRuns.id, runId), eq(sentinelSyncRuns.organizationId, agent.organizationId)));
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
