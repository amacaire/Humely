import { WholeOrganizationGuard } from '../auth/whole-organization.guard';
import { withInlineLogoForPreview } from '../common/email-kit/humely-logo';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { DatabaseService } from '../db/database.service';
import { SubscriptionGuard } from '../modules/subscription.guard';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { ComplianceRecordDto, CreateTeamChallengeDto, RecapSeasonDto, SendRecapDto } from './dto';
import { LeagueComplianceService } from './league-compliance.service';
import { LeagueImpactService } from './league-impact.service';
import { LeagueRecapService } from './league-recap.service';
import { loadLeagueScope } from './league-scope';
import { TeamChallengesService } from './team-challenges.service';

type Req_ = Request & { user?: AuthenticatedUser };

/**
 * The buyer's and the manager's tools around the Cyber League: impact before/after launch, team challenges, the end-of-season
 * recap e-mail, the "conforme France" kit. Same guards as the rest of the League admin API (session organisation, permissions,
 * subscription); a manager limited to some groups sees and acts on those groups only.
 */
@Controller('api/v1/gamification')
@UseGuards(JwtAuthGuard, PermissionsGuard, SubscriptionGuard)
export class LeagueToolsController {
  constructor(
    private readonly tenant: TenantService,
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly impactService: LeagueImpactService,
    private readonly challenges: TeamChallengesService,
    private readonly recap: LeagueRecapService,
    private readonly compliance: LeagueComplianceService,
  ) {}

  private scope(req: Req_, organizationId: string) {
    return loadLeagueScope(this.database, req.user!.sub, organizationId);
  }

  /** Report rate and time to report, before vs after the launch (`?launch=YYYY-MM-DD` to choose the date, e.g. the announcement). */
  @Get('impact')
  @RequirePermissions('gamification.view')
  async impact(@Req() req: Req_, @Query('launch') launch?: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.impactService.impact(organizationId, { launch: launch?.slice(0, 10), within: await this.scope(req, organizationId) });
  }

  @Get('team-challenges')
  @RequirePermissions('gamification.view')
  async teamChallenges(@Req() req: Req_, @Query('season') season?: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.challenges.list(organizationId, { seasonKey: season?.slice(0, 7), within: await this.scope(req, organizationId) });
  }

  /** Teams that can receive a challenge (at or above the confidentiality threshold). */
  @Get('team-challenges/teams')
  @RequirePermissions('gamification.manage')
  async eligibleTeams(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    return this.challenges.eligibleTeams(organizationId, await this.scope(req, organizationId));
  }

  @Post('team-challenges')
  @RequirePermissions('gamification.manage')
  async createTeamChallenge(@Req() req: Req_, @Body() body: CreateTeamChallengeDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const created = await this.challenges.create(organizationId, body, await this.scope(req, organizationId));
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'LEAGUE_TEAM_CHALLENGE_CREATED', resourceType: 'league_team_challenge', resourceId: created.id, metadata: { seasonKey: created.seasonKey, metric: body.metric, target: body.target } });
    return created;
  }

  @Delete('team-challenges/:id')
  @HttpCode(204)
  @RequirePermissions('gamification.manage')
  async deleteTeamChallenge(@Req() req: Req_, @Param('id', new ParseUUIDPipe()) id: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const removed = await this.challenges.remove(organizationId, id, await this.scope(req, organizationId));
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'LEAGUE_TEAM_CHALLENGE_DELETED', resourceType: 'league_team_challenge', resourceId: removed.id, metadata: { seasonKey: removed.seasonKey } });
  }

  /** Sendable months, audience sizes and the figures (sent, opened, clicked) of what was already sent. */
  @Get('recap')
  @RequirePermissions('gamification.manage')
  async recapOverview(@Req() req: Req_) {
    return this.recap.overview(this.tenant.requireTenantId(req.user));
  }

  @Get('recap/preview')
  @RequirePermissions('gamification.manage')
  async recapPreview(@Req() req: Req_, @Query() query: RecapSeasonDto) {
    const rendered = await this.recap.preview(this.tenant.requireTenantId(req.user), query.season);
    // A browser cannot load the `cid:` logo of an e-mail (it showed broken, ERR_UNKNOWN_URL_SCHEME): inlined for the preview only — the e-mail itself
    // keeps its attachment (audit of 2026-12-11; same treatment as the course invitation preview).
    return { ...rendered, html: withInlineLogoForPreview(rendered.html) };
  }

  @Post('recap/test')
  @HttpCode(200)
  @RequirePermissions('gamification.manage')
  async recapTest(@Req() req: Req_, @Body() body: RecapSeasonDto) {
    return this.recap.sendTest(this.tenant.requireTenantId(req.user), body.season, { email: req.user!.email });
  }

  /** E-mails every person of the audience their recap of a closed month — once per person and month, whatever the number of clicks. */
  @Post('recap/send')
  @HttpCode(202)
  @RequirePermissions('gamification.manage')
  // The recap goes to everyone of the organisation: a manager limited to some groups cannot send it (audit of 2026-12-11).
  @UseGuards(WholeOrganizationGuard)
  async recapSend(@Req() req: Req_, @Body() body: SendRecapDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const result = await this.recap.send(organizationId, body.season, { audience: body.audience, trackOpens: body.trackOpens, userId: req.user!.sub });
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'LEAGUE_RECAP_SENT', resourceType: 'organization', resourceId: organizationId, metadata: { season: body.season, audience: body.audience, trackOpens: body.trackOpens, queued: result.queued } });
    return result;
  }

  /** The "conforme France" kit: checklist, notices for employees and the CSE (generated from the settings in force). */
  @Get('compliance')
  @RequirePermissions('gamification.view')
  async complianceKit(@Req() req: Req_) {
    return this.compliance.kit(this.tenant.requireTenantId(req.user));
  }

  /** Dates the organisation informed its employees and its CSE (its own declaration). */
  @Put('compliance')
  @RequirePermissions('organization.settings.manage')
  async complianceRecord(@Req() req: Req_, @Body() body: ComplianceRecordDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const { record } = await this.compliance.updateRecord(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'LEAGUE_COMPLIANCE_UPDATED', resourceType: 'organization', resourceId: organizationId, metadata: { ...record } });
    return this.compliance.kit(organizationId);
  }
}
