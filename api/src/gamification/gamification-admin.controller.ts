import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { SubscriptionGuard } from '../modules/subscription.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { DatabaseService } from '../db/database.service';
import { challengeProgress, gamificationChallenges } from '../db/schema';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { PERIODS, effectiveSettings, type Period } from './engine';
import { ActivityDto, LeagueParticipationDto } from './dto';
import { GamificationQueryService } from './gamification-query.service';
import { GamificationQueueService } from './gamification-queue.service';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';
import { LeagueSeasonService } from './league-season.service';
import { inScope, type LeagueScope } from './scope';
import { loadLeagueScope } from './league-scope';

type Req_ = Request & { user?: AuthenticatedUser };

const period = (raw?: string, fallback: Period = 'month'): Period => (PERIODS.includes(raw as Period) ? (raw as Period) : fallback);

/** Admin API. The organisation ALWAYS comes from the session; no endpoint takes an organisation id, an XP amount or a badge. */
@Controller('api/v1')
// SubscriptionGuard: a paid feature — no access once the trial is over without an active subscription (same 402 as the modules).
@UseGuards(JwtAuthGuard, PermissionsGuard, SubscriptionGuard)
export class GamificationAdminController {
  constructor(
    private readonly gamification: GamificationService,
    private readonly query: GamificationQueryService,
    private readonly leaderboard: LeaderboardService,
    private readonly queue: GamificationQueueService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
    private readonly seasons: LeagueSeasonService,
  ) {}

  /** The Cyber League hub: season (podium, ranking, palmarès…) + the personal side when the signed-in user is also an employee. */
  @Get('gamification/league')
  @RequirePermissions('gamification.view')
  async league(@Req() req: Req_, @Query('season') season?: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.query.leagueHub(organizationId, { email: req.user?.email, season, identified: await this.managerSeesNames(req, organizationId), within: await this.scopeOf(req, organizationId) });
  }

  /** A signed-in user who is also an employee (same e-mail) joins or leaves the rankings as that employee — their own
   * choice only: there is no way to change anyone else's. */
  @Put('gamification/league/participation')
  @RequirePermissions('gamification.view')
  async participation(@Req() req: Req_, @Body() body: LeagueParticipationDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const employeeId = await this.seasons.employeeIdByEmail(organizationId, req.user?.email);
    if (!employeeId) throw new NotFoundException('Aucun collaborateur ne correspond à votre adresse e-mail.');
    return this.gamification.setLeagueParticipation(organizationId, employeeId, body.optIn);
  }

  @Get('gamification/overview')
  @RequirePermissions('gamification.view')
  async overview(@Req() req: Req_, @Query('period') p?: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.query.overview(organizationId, period(p), new Date(), await this.scopeOf(req, organizationId));
  }

  @Get('gamification/leaderboard')
  @RequirePermissions('gamification.view')
  /** The season ranking (season points of the month, `?season=YYYY-MM`) — the one individual ranking of the League. */
  async board(@Req() req: Req_, @Query('season') season?: string, @Query('limit') limit?: string) {
    const n = Math.min(50, Math.max(1, Number(limit) || 10));
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.seasons.ranking(organizationId, { seasonKey: season?.slice(0, 7), limit: n, identified: await this.managerSeesNames(req, organizationId), within: await this.scopeOf(req, organizationId) });
  }

  /**
   * A membership limited to some groups (employees/employee-scope.ts) sees every management view of the League — names,
   * ranks, per-person figures, aggregates — for those groups' people only (scope.ts). Re-read from the membership each time.
   */
  private async scopeOf(req: Req_, organizationId: string): Promise<LeagueScope> {
    return loadLeagueScope(this.database, req.user!.sub, organizationId);
  }

  /**
   * The managers' named view: ONLY when the organisation switched it on explicitly (`managerNames`, announced to every
   * employee) AND the user may see employees anyway. Otherwise a manager sees exactly what employees see.
   */
  private async managerSeesNames(req: Req_, organizationId: string) {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.managerNames) return false;
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    return permissions.includes('employees.view');
  }

  @Get('gamification/leaderboard/teams')
  @RequirePermissions('gamification.view')
  async teams(@Req() req: Req_, @Query('period') p?: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.leaderboard.teams(organizationId, period(p), new Date(), await this.scopeOf(req, organizationId));
  }

  @Get('gamification/badges')
  @RequirePermissions('gamification.view')
  async badges(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.query.badgeCatalog(organizationId, null, await this.scopeOf(req, organizationId));
  }

  /** Every employee's level and unlocked badges (recognition only) — shown in the Employees table. */
  @Get('gamification/employees/badges')
  @RequirePermissions('gamification.view')
  async employeesBadges(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    // Per-person engagement figures are part of the managers' named view: nothing without it.
    if (!(await this.managerSeesNames(req, organizationId))) return { enabled: false as const, byEmployee: {} };
    return this.query.employeesBadges(organizationId, await this.scopeOf(req, organizationId));
  }

  @Get('gamification/employees/:id/progress')
  @RequirePermissions('gamification.view')
  async employee(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    if (!(await this.managerSeesNames(req, organizationId))) return { enabled: false as const };
    return this.query.employeeProgress(organizationId, id, await this.scopeOf(req, organizationId));
  }

  /** Challenge catalogue with aggregate participation (counts only). */
  @Get('gamification/challenges')
  @RequirePermissions('gamification.view')
  async challenges(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const defs = await this.database.client
      .select()
      .from(gamificationChallenges)
      .where(and(eq(gamificationChallenges.isActive, true), or(isNull(gamificationChallenges.organizationId), eq(gamificationChallenges.organizationId, organizationId))));
    const counts = await this.database.client
      .select({ challengeId: challengeProgress.challengeId, started: sql<number>`count(distinct ${challengeProgress.employeeId})::int`, completed: sql<number>`(count(distinct ${challengeProgress.employeeId}) filter (where ${challengeProgress.status} = 'COMPLETED'))::int` })
      .from(challengeProgress)
      .where(and(eq(challengeProgress.organizationId, organizationId), inScope(challengeProgress.employeeId, await this.scopeOf(req, organizationId))))
      .groupBy(challengeProgress.challengeId);
    return defs.map((d) => ({ slug: d.slug, title: d.title, description: d.description, kind: d.kind, xpReward: d.xpReward, objective: d.objectives, started: counts.find((c) => c.challengeId === d.id)?.started ?? 0, completed: counts.find((c) => c.challengeId === d.id)?.completed ?? 0 }));
  }

  /** Client-side usage analytics of the admin screens (whitelisted types, no free text). */
  @Post('gamification/activity')
  @HttpCode(204)
  @RequirePermissions('gamification.view')
  async activity(@Req() req: Req_, @Body() body: ActivityDto) {
    await this.gamification.recordActivity(this.tenant.requireTenantId(req.user), { userId: req.user!.sub }, body.type, { ...(body.slug ? { slug: body.slug } : {}), ...(body.filter ? { filter: body.filter } : {}) });
  }

  /** Manual rebuild (also the backfill). Idempotent. */
  @Post('gamification/reconcile')
  @HttpCode(202)
  @RequirePermissions('gamification.manage')
  async reconcile(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    this.queue.requestReconcile(organizationId, 0);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'GAMIFICATION_RECONCILE_REQUESTED', resourceType: 'organization', resourceId: organizationId });
    return { queued: true };
  }

  @Get('settings/gamification')
  @RequirePermissions('organization.settings.manage')
  async getSettings(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    // The stored settings (kept as they are), plus whether the plan includes the Cyber League rankings (Pro).
    const [settings, leagueIncluded] = await Promise.all([this.gamification.getSettings(organizationId), this.gamification.leagueIncluded(organizationId)]);
    return { ...settings, leagueIncluded };
  }

  @Put('settings/gamification')
  @RequirePermissions('organization.settings.manage')
  async updateSettings(@Req() req: Req_, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const { settings, before } = await this.gamification.updateSettings(organizationId, body);
    await this.audit.record({
      organizationId, actorEmail: req.user!.email, action: 'GAMIFICATION_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId,
      metadata: { changed: Object.keys(settings).filter((k) => (settings as unknown as Record<string, unknown>)[k] !== (before as unknown as Record<string, unknown>)[k] && k !== 'enabledAt') },
    });
    // Switching the feature on (or changing what counts) derives the history with its original dates.
    this.queue.requestReconcile(organizationId, 0);
    return { ...settings, leagueIncluded: await this.gamification.leagueIncluded(organizationId) };
  }
}
