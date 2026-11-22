import { Controller, Get, Header, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CampaignReportShareService } from './campaign-report-share.service';

/**
 * Public, unauthenticated API behind a campaign's share link (`/r/:token` on the web app) — the
 * only identifier is the token; nothing here accepts a campaign id or organization id from the
 * client. See CampaignReportShareService for what it returns and why that's already safe to show
 * someone with no Humely account.
 */
@Controller('api/v1/public/report')
export class PublicCampaignReportController {
  constructor(private readonly reportShare: CampaignReportShareService) {}

  // Token-gated, per-reader data: no shared cache (a proxy or the browser's) may keep a copy once the link is revoked or has expired.
  @Get(':token')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  view(@Param('token') token: string) {
    return this.reportShare.resolveAndBuildReport(token);
  }
}
