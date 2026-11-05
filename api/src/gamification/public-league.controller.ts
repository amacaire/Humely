import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EmployeePortalService } from '../employees/employee-portal.service';
import { PERIODS, type Period } from './engine';
import { ActivityDto } from './dto';
import { GamificationQueryService } from './gamification-query.service';
import { GamificationService } from './gamification.service';
import { LeagueComplianceService } from './league-compliance.service';

/**
 * Public, unauthenticated API of the employee's personal page. The secret recipient token is the only identifier:
 * nothing here accepts an e-mail, a name, an employee id, an organisation id, an XP amount or a badge.
 */
@Controller('api/v1/public/league')
export class PublicLeagueController {
  constructor(
    private readonly query: GamificationQueryService,
    private readonly gamification: GamificationService,
    private readonly portal: EmployeePortalService,
    private readonly compliance: LeagueComplianceService,
  ) {}

  /** "Vos données et vos droits": the employees' information notice, generated from the organisation's settings in force. */
  @Get(':token/notice')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async notice(@Param('token') token: string) {
    const { organizationId } = await this.query.resolveToken(token);
    return this.compliance.employeeNotice(organizationId);
  }

  @Get(':token')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  view(@Param('token') token: string, @Query('period') period?: string, @Query('season') season?: string) {
    return this.query.employeeView(token, { period: PERIODS.includes(period as Period) ? (period as Period) : 'month', season: season?.slice(0, 7) });
  }

  @Post(':token/challenges/:slug/start')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async start(@Param('token') token: string, @Param('slug') slug: string) {
    const { organizationId, employeeId } = await this.query.resolveToken(token);
    return this.gamification.startChallenge(organizationId, employeeId, slug.slice(0, 60));
  }

  @Post(':token/activity')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async activity(@Param('token') token: string, @Body() body: ActivityDto) {
    const { organizationId, employeeId } = await this.query.resolveToken(token);
    await this.gamification.recordActivity(organizationId, { employeeId }, body.type, { ...(body.slug ? { slug: body.slug } : {}), ...(body.filter ? { filter: body.filter } : {}) });
  }

  /** "Mon espace" button on the League page. This token comes from a simulation e-mail, which people rightly forward to IT: it never
   * opens the space itself, the link goes to the person's own address. */
  @Post(':token/portal-link')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async portalLink(@Param('token') token: string) {
    const { organizationId, employeeId } = await this.query.resolveToken(token);
    const { sent, devPath } = await this.portal.sendLinkTo(organizationId, employeeId);
    return { sent, ...(devPath ? { _devPath: devPath } : {}) };
  }
}
