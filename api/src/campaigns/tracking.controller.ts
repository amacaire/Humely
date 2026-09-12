import { Controller, Get, HttpCode, Param, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { TrackingService } from './tracking.service';

const TRANSPARENT_PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7',
  'base64',
);

/** Public, unauthenticated endpoints hit from simulated phishing emails. Never expose organization/employee IDs here. */
@Controller('t')
@UseGuards(ThrottlerGuard)
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async click(@Param('token') token: string, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    try {
      const redirectUrl = await this.trackingService.recordClickAndGetRedirect(token, appUrl);
      res.redirect(302, redirectUrl);
    } catch {
      res.redirect(302, `${appUrl.replace(/\/$/, '')}/s/invalid`);
    }
  }

  @Get(':token/pixel')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async pixel(@Param('token') token: string, @Res() res: Response) {
    await this.trackingService.recordOpen(token).catch(() => undefined);
    res.set('Content-Type', 'image/gif');
    res.send(TRANSPARENT_PIXEL);
  }
}
