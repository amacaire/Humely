import { Controller, Get, Header, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ClientShareService } from '../portfolio/client-share.service';

/** The public read-only space of a client: no session, the link is the secret (a random token, only its hash stored). Throttled, never cached, never indexed. */
@Controller('api/v1/public/client-share')
export class PublicClientShareController {
  constructor(private readonly shares: ClientShareService) {}

  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex, nofollow')
  view(@Param('token') token: string) {
    return this.shares.view(token.slice(0, 200));
  }
}
