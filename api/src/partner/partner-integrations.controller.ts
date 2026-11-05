import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { CreateKeyDto, CreateWebhookDto, UpdateWebhookDto } from './dto';
import { PARTNER_SCOPES, SCOPE_LABELS } from './partner-keys';
import { PartnerKeysService } from './partner-keys.service';
import { PartnerWebhooksService } from './partner-webhooks.service';
import { EVENT_LABELS, WEBHOOK_EVENTS } from './partner-webhooks';

type Req_ = Request & { user?: AuthenticatedUser };

/** Where a reseller manages THEIR OWN keys and webhooks (session auth). Everything is looked up by the caller's id: another account's key is a 404. */
@Controller('api/v1/portfolio/integrations')
@UseGuards(JwtAuthGuard)
export class PartnerIntegrationsController {
  constructor(private readonly keys: PartnerKeysService, private readonly webhooks: PartnerWebhooksService) {}

  @Get('meta')
  meta() {
    return { scopes: PARTNER_SCOPES.map((value) => ({ value, label: SCOPE_LABELS[value] })), events: WEBHOOK_EVENTS.map((value) => ({ value, label: EVENT_LABELS[value] })), baseUrl: '/api/v1/partner' };
  }

  @Get('keys') listKeys(@Req() req: Req_) { return this.keys.list(req.user!.sub); }
  @Post('keys') createKey(@Req() req: Req_, @Body() body: CreateKeyDto) { return this.keys.create(req.user!.sub, req.user!.email, body); }
  @Delete('keys/:id') @HttpCode(200) revokeKey(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.keys.revoke(req.user!.sub, req.user!.email, id); }

  @Get('webhooks') listWebhooks(@Req() req: Req_) { return this.webhooks.list(req.user!.sub); }
  @Post('webhooks') createWebhook(@Req() req: Req_, @Body() body: CreateWebhookDto) { return this.webhooks.create(req.user!.sub, req.user!.email, body); }
  @Patch('webhooks/:id') updateWebhook(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdateWebhookDto) { return this.webhooks.update(req.user!.sub, req.user!.email, id, body); }
  @Delete('webhooks/:id') @HttpCode(200) removeWebhook(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.webhooks.remove(req.user!.sub, req.user!.email, id); }
  @Get('webhooks/:id/deliveries') deliveries(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.webhooks.deliveries(req.user!.sub, id); }
  @Post('webhooks/:id/ping') @HttpCode(200) ping(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.webhooks.ping(req.user!.sub, id); }
  @Post('webhooks/:id/deliveries/:deliveryId/redeliver') @HttpCode(200) redeliver(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Param('deliveryId', new LooseUuidPipe()) deliveryId: string) { return this.webhooks.redeliver(req.user!.sub, id, deliveryId); }
}
