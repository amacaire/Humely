import { landingJourneyScript } from './landing-journey-asset';
import { Body, Controller, Get, GoneException, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CampaignStrengthDto } from '../password-health/dto';
import { landingStrengthScript } from './landing-strength-asset';
import { TrackingService, type RequestContext } from './tracking.service';

const contextOf = (req: Request): RequestContext => ({ method: req.method, userAgent: req.get('user-agent') ?? null });

/** Where a person lands when their link could not be followed: an unknown/erased link says so; any other failure
 * (a temporary error) still sends them to their learning page — which has its own error and retry screen — rather than
 * telling them a perfectly valid link "is no longer valid". */
const fallbackFor = (error: unknown, appUrl: string, token: string) =>
  error instanceof GoneException ? `${appUrl.replace(/\/$/, '')}/s/invalid` : `${appUrl.replace(/\/$/, '')}/s/${encodeURIComponent(token)}`;

const TRANSPARENT_PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBTAA7',
  'base64',
);

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return "'self'";
  }
};

/**
 * CSP of the simulated page. The global helmet policy (form-action 'self', upgrade-insecure-requests, img-src 'self')
 * made the browser block the form's redirect to the front-end and hide remote images. This one lets the page look
 * exactly as designed (inline styles, remote images/fonts) and lets the form go to the API and on to the learning page —
 * while still allowing no script at all and no framing.
 */
const landingPageCsp = (apiUrl: string, appUrl: string, withScript = false, withJourney = false) =>
  ["default-src 'none'", ...(withScript || withJourney ? [`script-src ${originOf(apiUrl)}`] : []), ...(withScript ? [`connect-src ${originOf(apiUrl)}`] : []), "style-src 'unsafe-inline' https: http:", 'img-src https: http: data:', 'font-src https: http: data:', `form-action ${originOf(apiUrl)} ${originOf(appUrl)}`, "base-uri 'none'", "frame-ancestors 'none'"].join('; ');

/** Public, unauthenticated endpoints hit from simulated phishing emails. Never expose organization/employee IDs here. */
@Controller()
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('t/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async click(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    try {
      const redirectUrl = await this.trackingService.recordClickAndGetRedirect(token, appUrl, apiUrl, contextOf(req));
      res.redirect(302, redirectUrl);
    } catch (error) {
      res.redirect(302, fallbackFor(error, appUrl, token));
    }
  }

  @Get('t/:token/pixel')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async pixel(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    await this.trackingService.recordOpen(token, contextOf(req)).catch(() => undefined);
    res.set('Content-Type', 'image/gif');
    res.send(TRANSPARENT_PIXEL);
  }

  /** Serves the (sanitized, form-neutered) landing page template for a campaign — fully isolated
   * from the main Humely app: no shared cookies/session, no script execution beyond what a static
   * replica page needs (scripts are stripped at save time by the sanitizer). */
  @Get('p/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async landingPage(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    try {
      const { html, withScript, withJourney } = await this.trackingService.getLandingPage(token, apiUrl, appUrl, contextOf(req));
      res.set('Content-Type', 'text/html; charset=utf-8');
      res.set('Content-Security-Policy', landingPageCsp(apiUrl, appUrl, withScript, withJourney));
      res.set('Cache-Control', 'no-store');
      res.send(html);
    } catch (error) {
      res.redirect(302, fallbackFor(error, appUrl, token));
    }
  }

  /** The second page of a two-page journey. A campaign with a single page has none: the visitor goes where an error always goes. */
  @Get('p/:token/next')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async landingSecondPage(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    try {
      const { html, withScript, withJourney } = await this.trackingService.getLandingPage(token, apiUrl, appUrl, contextOf(req), 2);
      res.set('Content-Type', 'text/html; charset=utf-8');
      res.set('Content-Security-Policy', landingPageCsp(apiUrl, appUrl, withScript, withJourney));
      res.set('Cache-Control', 'no-store');
      res.send(html);
    } catch (error) {
      res.redirect(302, fallbackFor(error, appUrl, token));
    }
  }

  /** What the form of the FIRST page of a journey submits to: nothing is read or recorded, the visitor just goes on to the second page. */
  @Post('p/:token/continue')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  continueToSecondPage(@Param('token') token: string, @Res() res: Response) {
    const apiUrl = (process.env.API_URL ?? 'http://localhost:3001').replace(/\/$/, '');
    // 303: the follow-up is a GET, and the (empty) POST is never replayed.
    res.redirect(303, `${apiUrl}/p/${encodeURIComponent(token)}/next`);
  }

  /** The small script that carries the e-mail from the first page of a two-page journey to the second, in the browser only. */
  @Get('p/_assets/landing-journey.js')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  landingJourneyAsset(@Res() res: Response) {
    const script = landingJourneyScript();
    if (!script.available) {
      res.status(404).end();
      return;
    }
    res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', ETag: `"${script.version}"` });
    res.send(script.body);
  }

  /** The small script that measures password strength locally on simulated login pages (opt-in per organisation). */
  @Get('p/_assets/landing-strength.js')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  landingStrengthAsset(@Res() res: Response) {
    const script = landingStrengthScript();
    if (!script.available) {
      res.status(404).end();
      return;
    }
    res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', ETag: `"${script.version}"` });
    res.send(script.body);
  }

  /**
   * Receives ONE coarse strength level measured in the browser (never the value: the DTO accepts nothing else and rejects
   * any extra field). Same 204 whatever happens, so it reveals nothing about tokens or settings.
   */
  @Post('p/:token/strength')
  @HttpCode(204)
  // Generous: a whole office often shares one public IP, and each person posts exactly once.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async landingStrength(@Param('token') token: string, @Body() body: CampaignStrengthDto) {
    await this.trackingService.recordPasswordStrength(token, body.level).catch(() => undefined);
  }

  /** Whatever the simulated victim "submitted" is discarded here — never read, logged, or stored. */
  @Post('p/:token/submit')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async submitLandingPage(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    try {
      const redirectUrl = await this.trackingService.recordFormSubmission(token, appUrl, contextOf(req));
      // 303: the follow-up is a GET, and the (empty) POST is never replayed.
      res.redirect(303, redirectUrl);
    } catch (error) {
      res.redirect(303, fallbackFor(error, appUrl, token));
    }
  }
}
