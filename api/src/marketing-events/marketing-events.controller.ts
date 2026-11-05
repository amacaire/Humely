import { BadRequestException, Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { MarketingEventError } from './marketing-event';
import { MarketingEventsService } from './marketing-events.service';

const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 365;

/** Unauthenticated: this is logged by anonymous visitors on the public marketing/signup pages, who by definition
 * have no session yet. A generous but real limit — page views legitimately fire often — keeps this from being an
 * open flood vector; the payload itself is a closed whitelist (see marketing-event.ts), never arbitrary JSON. */
@Controller('api/v1/public/marketing-events')
export class PublicMarketingEventsController {
  constructor(private readonly events: MarketingEventsService) {}

  @Post()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async record(@Body() body: unknown) {
    try {
      await this.events.record(body);
    } catch (error) {
      if (error instanceof MarketingEventError) throw new BadRequestException(error.message);
      throw error;
    }
    return { ok: true };
  }
}

/** This is Humely's own traffic/conversion data (not any organization's), so it's gated the same way the platform
 * catalogue is — PlatformAdminGuard, never a tenant permission. */
@Controller('api/v1/admin/marketing-events')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminMarketingEventsController {
  constructor(private readonly events: MarketingEventsService) {}

  @Get('summary')
  summary(@Query('rangeDays') rangeDays?: string) {
    const parsed = rangeDays ? Number(rangeDays) : DEFAULT_RANGE_DAYS;
    const days = Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.round(parsed), MAX_RANGE_DAYS) : DEFAULT_RANGE_DAYS;
    return this.events.summary(days);
  }
}
