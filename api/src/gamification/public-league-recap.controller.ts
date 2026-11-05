import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { RecapSubscriptionDto } from './dto';
import { LeagueRecapService } from './league-recap.service';

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

/**
 * The links of the monthly recap e-mail. Public, unauthenticated: the secret per-e-mail token is the only identifier. GET requests
 * never change a preference (mail scanners follow links): unsubscribing is a PUT from the page the link opens.
 */
@Controller('api/v1/public/league-recap')
export class PublicLeagueRecapController {
  constructor(private readonly recap: LeagueRecapService) {}

  @Get(':token/open.gif')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header('Content-Type', 'image/gif')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  async pixel(@Param('token') token: string, @Res() res: Response) {
    await this.recap.markOpened(token.slice(0, 200));
    res.end(PIXEL);
  }

  /** "Voir mon espace" in the e-mail: only leads to the recap page, where a button (POST below) opens the space. */
  @Get(':token/go')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  go(@Param('token') token: string, @Res() res: Response) {
    res.redirect(302, this.recap.go(token.slice(0, 200)));
  }

  @Post(':token/open-space')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  openSpace(@Param('token') token: string) {
    return this.recap.openSpace(token.slice(0, 200));
  }

  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  status(@Param('token') token: string) {
    return this.recap.status(token.slice(0, 200));
  }

  @Put(':token/subscription')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  subscription(@Param('token') token: string, @Body() body: RecapSubscriptionDto) {
    return this.recap.setSubscribed(token.slice(0, 200), body.subscribed);
  }
}
