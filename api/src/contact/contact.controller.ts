import { BadRequestException, Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { ContactMessageError } from './contact-message';
import { ContactService } from './contact.service';

/** Unauthenticated, same as marketing-events: a visitor filling out /contact has no session. The throttle is
 * tight (not the generous page-view limit) since a real visitor submits this form once, maybe twice. */
@Controller('api/v1/public/contact')
export class PublicContactController {
  constructor(private readonly contact: ContactService) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async submit(@Body() body: unknown) {
    try {
      await this.contact.submit(body);
    } catch (error) {
      if (error instanceof ContactMessageError) throw new BadRequestException(error.message);
      throw error;
    }
    // Always the same response, honeypot hit or not — a bot never learns which field gave it away.
    return { ok: true };
  }
}

/** Humely's own inbox, not any organization's — gated like the marketing-events/platform catalogue, via
 * PlatformAdminGuard rather than a tenant permission. */
@Controller('api/v1/admin/contact')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminContactController {
  constructor(private readonly contact: ContactService) {}

  @Get()
  list() {
    return this.contact.list();
  }
}
