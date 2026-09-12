import { Controller, Get, HttpCode, Param, Post, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { TrackingService } from './tracking.service';

const TRANSPARENT_PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7',
  'base64',
);

/** Public, unauthenticated endpoints hit from simulated phishing emails. Never expose organization/employee IDs here. */
@Controller()
@UseGuards(ThrottlerGuard)
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('t/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async click(@Param('token') token: string, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    try {
      const redirectUrl = await this.trackingService.recordClickAndGetRedirect(token, appUrl, apiUrl);
      res.redirect(302, redirectUrl);
    } catch {
      res.redirect(302, `${appUrl.replace(/\/$/, '')}/s/invalid`);
    }
  }

  @Get('t/:token/pixel')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async pixel(@Param('token') token: string, @Res() res: Response) {
    await this.trackingService.recordOpen(token).catch(() => undefined);
    res.set('Content-Type', 'image/gif');
    res.send(TRANSPARENT_PIXEL);
  }

  /** Serves the (sanitized, form-neutered) landing page template for a campaign — fully isolated
   * from the main Humely app: no shared cookies/session, no script execution beyond what a static
   * replica page needs (scripts are stripped at save time by the sanitizer). */
  @Get('p/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async landingPage(@Param('token') token: string, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    try {
      const html = await this.trackingService.getLandingPage(token, apiUrl, appUrl);
      res.set('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch {
      res.redirect(302, `${appUrl.replace(/\/$/, '')}/s/invalid`);
    }
  }

  /** Whatever the simulated victim "submitted" is discarded here — never read, logged, or stored. */
  @Post('p/:token/submit')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async submitLandingPage(@Param('token') token: string, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    try {
      const redirectUrl = await this.trackingService.recordFormSubmission(token, appUrl);
      res.redirect(302, redirectUrl);
    } catch {
      res.redirect(302, `${appUrl.replace(/\/$/, '')}/s/invalid`);
    }
  }
}
