import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { RECOMMENDATION_STATUSES, type RecommendationStatus } from './engine/recommendations';
import { DEPLOYMENT_LIMITS, DEPLOYMENT_MODES, type DeploymentMode, deploymentDocument, parseRunAs } from './engine/agent-deployment';
import { SentinelAgentReleasesService } from './sentinel-agent-releases.service';
import { SentinelAgentService } from './sentinel-agent.service';
import { SentinelConnectError, SentinelConnectionsService } from './sentinel-connections.service';
import { SentinelQueryService } from './sentinel-query.service';
import { SentinelQueueService } from './sentinel-queue.service';
import { SentinelSyncService } from './sentinel-sync.service';
import { sentinelMicrosoftConfig } from './sentinel.config';
import { AppException } from '../common/app-exception';

type Req_ = Request & { user?: AuthenticatedUser };

class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
class IdentityQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['ENTRA', 'AD']) source?: string;
  @IsOptional() @IsIn(['USER', 'GUEST', 'SERVICE_PRINCIPAL', 'SERVICE_ACCOUNT']) kind?: string;
  @IsOptional() @IsIn(['REGISTERED', 'NOT_REGISTERED', 'UNKNOWN', 'NOT_VERIFIABLE']) mfa?: string;
  @IsOptional() @IsIn(['true', 'false']) enabled?: string;
  @IsOptional() @IsIn(['true', 'false']) privileged?: string;
  @IsOptional() @IsIn(['NONE', 'SUSPECTED', 'CONFIRMED']) serviceAccount?: string;
  @IsOptional() @IsUUID() connectionId?: string;
  @IsOptional() @IsIn(['true', 'false']) includeMissing?: string;
}
class FindingQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['OPEN', 'RESOLVED', 'NOT_VERIFIABLE']) state?: string;
  @IsOptional() @IsIn(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']) severity?: string;
  @IsOptional() @IsString() @MaxLength(40) ruleId?: string;
  @IsOptional() @IsIn(['MFA', 'PRIVILEGE', 'HYGIENE', 'HYBRID', 'COLLECTION']) category?: string;
  @IsOptional() @IsIn(['CLOUD', 'LOCAL', 'HYBRID']) scope?: string;
  @IsOptional() @IsUUID() connectionId?: string;
  @IsOptional() @IsUUID() identityId?: string;
  @IsOptional() @IsIn(['true', 'false']) includeDuplicates?: string;
}
class CorrelationQuery extends PageQuery {
  @IsOptional() @IsIn(['CONFIRMED', 'PROBABLE', 'AMBIGUOUS', 'REJECTED']) status?: string;
}
class HistoryQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(730) days?: number;
}
class ConnectMicrosoftBody {
  @IsString() @MaxLength(64) tenantId!: string;
}
class AdConnectionBody {
  @IsString() @MinLength(2) @MaxLength(120) label!: string;
}
class AgentBody {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
}
class EnrollmentKeyBody {
  @IsString() @MinLength(2) @MaxLength(120) label!: string;
  @IsInt() @Min(1) @Max(DEPLOYMENT_LIMITS.maxUsesPerKey) maxUses!: number;
  @IsInt() @Min(DEPLOYMENT_LIMITS.minTtlHours) @Max(DEPLOYMENT_LIMITS.maxTtlHours) ttlHours!: number;
  @IsIn(DEPLOYMENT_MODES) mode!: DeploymentMode;
  @IsOptional() @IsObject() runAs?: Record<string, unknown>;
}
class AutoSyncBody {
  @IsBoolean() enabled!: boolean;
}
class RecommendationBody {
  @IsIn(RECOMMENDATION_STATUSES) status!: RecommendationStatus;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class CorrelationBody {
  @ValidateIf((_, value) => value !== null) @IsIn(['CONFIRMED', 'REJECTED']) decision!: 'CONFIRMED' | 'REJECTED' | null;
}
/** P2-9: a documented exception on a finding. */
class FindingExceptionBody {
  @IsString() @MinLength(10) @MaxLength(500) reason!: string;
  @IsISO8601() until!: string;
}
class SettingsBody {
  @IsInt() @Min(30) @Max(730) inactivityDays!: number;
  @IsInt() @Min(24) @Max(720) staleAfterHours!: number;
  @IsInt() @Min(30) @Max(1825) retentionDays!: number;
}
class CallbackQuery {
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() tenant?: string;
  @IsOptional() @IsString() admin_consent?: string;
  @IsOptional() @IsString() error?: string;
  @IsOptional() @IsString() error_description?: string;
  @IsOptional() @IsString() error_subcode?: string;
  @IsOptional() @IsString() error_uri?: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsString() trace_id?: string;
  @IsOptional() @IsString() correlation_id?: string;
  @IsOptional() @IsString() timestamp?: string;
  // Returned by the administrator's sign-in (authorization code flow).
  @IsOptional() @IsString() @MaxLength(4096) code?: string;
  @IsOptional() @IsString() session_state?: string;
}

/**
 * Microsoft's redirects come from the browser, without a session: the single-use state is what authorises them, so this lives outside the guarded
 * controller. The consent redirect leads to the administrator's sign-in (a Microsoft URL built server-side from the configured tenant), and only the
 * sign-in, once proven, connects the tenant.
 */
@Controller('api/v1/sentinel/connections/microsoft')
export class SentinelMicrosoftCallbackController {
  constructor(private readonly connections: SentinelConnectionsService, private readonly sync: SentinelSyncService, private readonly queue: SentinelQueueService) {}

  @Get('callback')
  async callback(@Query() query: CallbackQuery, @Res() res: Response) {
    const web = sentinelMicrosoftConfig()?.webUrl ?? process.env.APP_URL ?? 'http://localhost:3000';
    try {
      const outcome = await this.connections.completeMicrosoftConnect(query);
      if (outcome.kind === 'SIGN_IN') return res.redirect(outcome.url);
      const { connectionId, organizationId } = outcome;
      // The first collection starts on its own: the parcours continues from the connections page, which follows it.
      const run = await this.sync.createRun(organizationId, connectionId, 'MANUAL', null);
      this.queue.enqueue({ kind: 'ENTRA_RUN', organizationId, runId: run.id });
      res.redirect(`${web}/sentinel/connections?connected=1`);
    } catch (error) {
      res.redirect(`${web}/sentinel/connections?error=${encodeURIComponent(error instanceof SentinelConnectError ? error.code : 'GRAPH_UNAVAILABLE')}`);
    }
  }
}

/** Humely Sentinel. The organisation always comes from the session; read and manage rights are separate, and nothing here can modify a client's environment. */
@Controller('api/v1/sentinel')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
@RequireModule('SENTINEL')
export class SentinelController {
  constructor(
    private readonly query: SentinelQueryService,
    private readonly connections: SentinelConnectionsService,
    private readonly sync: SentinelSyncService,
    private readonly queue: SentinelQueueService,
    private readonly agents: SentinelAgentService,
    private readonly releases: SentinelAgentReleasesService,
    private readonly tenant: TenantService,
  ) {}

  /** The address agents reach Humely at: SENTINEL_AGENT_API_URL, else API_URL (the public origin of the API). */
  private agentApiUrl() {
    const value = process.env.SENTINEL_AGENT_API_URL ?? process.env.API_URL;
    if (!value) throw new AppException('NOT_CONFIGURED', 'L’adresse publique de l’API n’est pas configurée sur ce serveur.', 503);
    return new URL(value).origin;
  }

  private async issueKey(req: Req_, connectionId: string, body: EnrollmentKeyBody) {
    const runAs = parseRunAs(body.runAs);
    if (!runAs) throw new AppException('INVALID_RUN_AS', 'Compte d’exécution invalide : indiquez un gMSA sous la forme DOMAINE\\nom$.', 400);
    const issued = await this.agents.issueEnrollmentKey(this.org(req), connectionId, { label: body.label, maxUses: body.maxUses, ttlHours: body.ttlHours, mode: body.mode, runAs }, this.actor(req));
    const document = deploymentDocument({ apiUrl: this.agentApiUrl(), token: issued.enrollmentToken, expiresAt: issued.expiresAt, maxUses: issued.maxUses, connectionLabel: issued.connectionLabel, organizationName: issued.organizationName, runAs, mode: body.mode });
    return { issued, document };
  }

  private org(req: Req_) {
    return this.tenant.requireTenantId(req.user);
  }
  private actor(req: Req_) {
    return { userId: req.user!.sub, email: req.user!.email };
  }

  @Get('overview') @RequirePermissions('sentinel.view')
  overview(@Req() req: Req_) {
    return this.query.overview(this.org(req));
  }
  @Get('history') @RequirePermissions('sentinel.view')
  history(@Req() req: Req_, @Query() q: HistoryQuery) {
    return this.query.history(this.org(req), q.days);
  }
  @Get('controls') @RequirePermissions('sentinel.view')
  controls(@Req() req: Req_) {
    return this.query.controls(this.org(req));
  }
  @Get('rules') @RequirePermissions('sentinel.view')
  rules() {
    return this.query.rules();
  }

  @Get('identities') @RequirePermissions('sentinel.view')
  identities(@Req() req: Req_, @Query() q: IdentityQuery) {
    return this.query.identities(this.org(req), q);
  }
  @Get('identities/:id') @RequirePermissions('sentinel.view')
  identity(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.query.identity(this.org(req), id);
  }

  @Get('findings/export.csv') @RequirePermissions('sentinel.export')
  async exportFindings(@Req() req: Req_, @Query() q: FindingQuery, @Res() res: Response) {
    const csv = await this.query.exportFindings(this.org(req), q, req.user!.email);
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="sentinel-constats.csv"');
    res.send(csv);
  }
  @Get('findings') @RequirePermissions('sentinel.view')
  findings(@Req() req: Req_, @Query() q: FindingQuery) {
    return this.query.findings(this.org(req), q);
  }
  @Get('findings/:id') @RequirePermissions('sentinel.view')
  finding(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.query.finding(this.org(req), id);
  }

  @Put('findings/:id/exception') @RequirePermissions('sentinel.admin')
  async setFindingException(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: FindingExceptionBody) {
    const organizationId = this.org(req);
    const finding = await this.query.setFindingException(organizationId, id, body.reason, new Date(body.until), req.user!.email);
    this.queue.enqueue({ kind: 'ANALYSE', organizationId });
    return finding;
  }
  @Delete('findings/:id/exception') @RequirePermissions('sentinel.admin')
  async clearFindingException(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.org(req);
    const finding = await this.query.clearFindingException(organizationId, id, req.user!.email);
    this.queue.enqueue({ kind: 'ANALYSE', organizationId });
    return finding;
  }

  @Get('recommendations') @RequirePermissions('sentinel.view')
  recommendations(@Req() req: Req_) {
    return this.query.recommendations(this.org(req));
  }
  @Get('recommendations/:key/history') @RequirePermissions('sentinel.view')
  recommendationHistory(@Req() req: Req_, @Param('key') key: string) {
    return this.query.recommendationHistory(this.org(req), key.slice(0, 60));
  }
  @Patch('recommendations/:key') @RequirePermissions('sentinel.recommendations.manage')
  setRecommendation(@Req() req: Req_, @Param('key') key: string, @Body() body: RecommendationBody) {
    return this.query.setRecommendationStatus(this.org(req), key.slice(0, 60), body.status, body.note, req.user!.email);
  }

  @Get('correlations') @RequirePermissions('sentinel.view')
  correlations(@Req() req: Req_, @Query() q: CorrelationQuery) {
    return this.query.correlations(this.org(req), q);
  }
  @Patch('correlations/:id') @RequirePermissions('sentinel.admin')
  decideCorrelation(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: CorrelationBody) {
    return this.query.decideCorrelation(this.org(req), id, body.decision, req.user!.email);
  }

  @Get('settings') @RequirePermissions('sentinel.view')
  settings(@Req() req: Req_) {
    return this.query.getSettings(this.org(req));
  }
  @Put('settings') @RequirePermissions('sentinel.admin')
  updateSettings(@Req() req: Req_, @Body() body: SettingsBody) {
    return this.query.updateSettings(this.org(req), body, req.user!.email);
  }

  @Get('connections') @RequirePermissions('sentinel.view')
  listConnections(@Req() req: Req_) {
    return this.connections.list(this.org(req));
  }
  @Get('connections/revoked') @RequirePermissions('sentinel.admin')
  revoked(@Req() req: Req_) {
    return this.connections.revokedConnections(this.org(req));
  }
  @Post('connections/microsoft') @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  connectMicrosoft(@Req() req: Req_, @Body() body: ConnectMicrosoftBody) {
    return this.connections.beginMicrosoftConnect(this.org(req), this.actor(req), body.tenantId.trim());
  }
  @Post('connections/ad') @RequirePermissions('sentinel.connections.manage')
  createAd(@Req() req: Req_, @Body() body: AdConnectionBody) {
    return this.connections.createAdConnection(this.org(req), this.actor(req), body.label);
  }
  @Post('connections/:id/check') @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  check(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.connections.checkMicrosoftConnection(this.org(req), id);
  }
  @Post('connections/:id/sync') @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async startSync(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.org(req);
    const connection = await this.sync.activeConnection(organizationId, id);
    if (connection.kind !== 'ENTRA') throw new AppException('AGENT_COLLECTS', 'Un agent local lance lui-même ses collectes : Humely ne peut pas lui envoyer de commande.', 400);
    if (!sentinelMicrosoftConfig()) throw new AppException('NOT_CONFIGURED', 'La connexion Microsoft 365 de Sentinel n’est pas activée sur ce serveur.', 503);
    const run = await this.sync.createRun(organizationId, id, 'MANUAL', req.user!.sub);
    this.queue.enqueue({ kind: 'ENTRA_RUN', organizationId, runId: run.id });
    return { runId: run.id, status: run.status };
  }
  @Get('connections/:id/runs') @RequirePermissions('sentinel.view')
  runs(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.connections.runs(this.org(req), id);
  }
  @Patch('connections/:id/auto-sync') @RequirePermissions('sentinel.connections.manage')
  autoSync(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: AutoSyncBody) {
    return this.connections.setAutoSync(this.org(req), id, body.enabled, this.actor(req));
  }
  @Delete('connections/:id') @RequirePermissions('sentinel.connections.manage')
  revoke(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.connections.revoke(this.org(req), id, this.actor(req));
  }
  @Delete('connections/:id/data') @RequirePermissions('sentinel.admin')
  purge(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.connections.purge(this.org(req), id, this.actor(req));
  }

  @Post('connections/:id/agents') @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  createAgent(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: AgentBody) {
    return this.agents.issueEnrollment(this.org(req), id, body.name, this.actor(req));
  }
  /** A deployment key whose token is shown once (manual installation, or a package assembled by the administrator). */
  @Post('connections/:id/enrollment-keys') @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async createEnrollmentKey(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: EnrollmentKeyBody, @Res({ passthrough: true }) res: Response) {
    const { issued, document } = await this.issueKey(req, id, body);
    res.set('Cache-Control', 'no-store');
    return { keyId: issued.keyId, enrollmentToken: issued.enrollmentToken, expiresAt: issued.expiresAt, maxUses: issued.maxUses, apiUrl: document.apiUrl, deployment: document };
  }

  /**
   * The deployment package: the verified release archive with humely-deployment.json (holding a new deployment key's token) added. The token exists
   * only in this response; Humely keeps its hash. Refused before any key is made if no verified release is available.
   */
  @Post('connections/:id/deployment-package') @HttpCode(200) @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async deploymentPackage(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: EnrollmentKeyBody, @Res() res: Response) {
    const release = this.releases.current();
    if (!release) throw new AppException('AGENT_RELEASE_UNAVAILABLE', 'Aucune version vérifiée de l’agent n’est disponible sur ce serveur.', 503);
    const { document } = await this.issueKey(req, id, body);
    const archive = await this.releases.packageWith(release, `${JSON.stringify(document, null, 2)}\n`);
    res.set({ 'Content-Type': 'application/zip', 'Content-Length': String(archive.size), 'Content-Disposition': `attachment; filename="${archive.fileName}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    archive.stream.pipe(res);
  }

  /**
   * The single-file installer HumelySentinelSetup-<version>.exe: the verified agent executable with the deployment document (holding a new
   * deployment key's token) appended. One file to double-click, or to deploy silently (`/quiet`) with GPO, Intune, ConfigMgr or PDQ.
   * Refused before any key is made if no verified release can give one.
   */
  @Post('connections/:id/deployment-installer') @HttpCode(200) @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async deploymentInstaller(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: EnrollmentKeyBody, @Res() res: Response) {
    const release = this.releases.current();
    if (!release) throw new AppException('AGENT_RELEASE_UNAVAILABLE', 'Aucune version vérifiée de l’agent n’est disponible sur ce serveur.', 503);
    if (!release.installer.available) throw new AppException('AGENT_INSTALLER_UNAVAILABLE', 'Cette version de l’agent ne peut pas être livrée en installateur unique : téléchargez le package complet.', 409);
    const { document } = await this.issueKey(req, id, body);
    const installer = await this.releases.installerWith(release, `${JSON.stringify(document)}\n`);
    res.set({ 'Content-Type': 'application/vnd.microsoft.portable-executable', 'Content-Length': String(installer.size), 'Content-Disposition': `attachment; filename="${installer.fileName}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    installer.stream.pipe(res);
  }

  @Delete('enrollment-keys/:id') @RequirePermissions('sentinel.connections.manage')
  revokeEnrollmentKey(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.agents.revokeEnrollmentKey(this.org(req), id, this.actor(req));
  }

  /** The agent version available, its files and their SHA-256: what the administrator compares before deploying. */
  @Get('agent-releases/current') @RequirePermissions('sentinel.view')
  currentRelease() {
    return this.releases.describe(this.releases.current());
  }

  @Get('agent-releases/current/files/:name') @RequirePermissions('sentinel.connections.manage') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  releaseFile(@Param('name') name: string, @Res() res: Response) {
    const release = this.releases.current();
    if (!release) throw new AppException('AGENT_RELEASE_UNAVAILABLE', 'Aucune version vérifiée de l’agent n’est disponible sur ce serveur.', 503);
    const file = this.releases.file(release, name);
    if (!file) throw new AppException('NOT_FOUND', 'Fichier inconnu.', 404);
    const sha256 = release.files.find((f) => f.name === name)?.sha256;
    res.set({ 'Content-Type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'Content-Length': String(file.size), 'Content-Disposition': `attachment; filename="${name}"`, 'X-Content-Type-Options': 'nosniff', ...(sha256 ? { 'X-Content-SHA256': sha256 } : {}) });
    file.stream.pipe(res);
  }

  @Delete('agents/:id') @RequirePermissions('sentinel.connections.manage')
  revokeAgent(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.agents.revokeAgent(this.org(req), id, this.actor(req));
  }
}
