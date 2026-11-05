import { Body, Controller, Get, Headers, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { CreatePartnerOrganizationDto, PartnerImportDto, PartnerInviteDto } from './dto';
import { PartnerApiGuard, type PartnerRequest } from './partner-api.guard';
import { PartnerApiService } from './partner-api.service';
import { cleanIdempotencyKey } from './partner-keys';

/**
 * The public partner API (docs/api/partner-api.md): provisioning from a PSA or a CRM. Authenticated by a key, never by a session. A key acts AS its account, so
 * the account's own rights in each organisation decide; a refusal is 403 (with the reason), an organisation the account is not part of is 404.
 */
@Controller('api/v1/partner')
@UseGuards(PartnerApiGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class PartnerApiController {
  constructor(private readonly api: PartnerApiService) {}

  @Get('me')
  me(@Req() req: PartnerRequest) {
    return { email: req.partner!.email, scopes: req.partner!.scopes };
  }

  @Get('organizations')
  list(@Req() req: PartnerRequest) {
    return this.api.listOrganizations(req.partner!);
  }

  @Post('organizations')
  async create(@Req() req: PartnerRequest, @Body() body: CreatePartnerOrganizationDto, @Headers('idempotency-key') idem: string | undefined, @Res({ passthrough: true }) res: Response) {
    const r = await this.api.idempotent(req.partner!, cleanIdempotencyKey(idem), body, () => this.api.createOrganization(req.partner!, body));
    res.status(r.replayed ? 200 : 201);
    if (r.replayed) res.setHeader('Idempotent-Replayed', 'true');
    return r.body;
  }

  @Post('organizations/:id/invitations')
  async invite(@Req() req: PartnerRequest, @Param('id', new LooseUuidPipe()) id: string, @Body() body: PartnerInviteDto, @Headers('idempotency-key') idem: string | undefined, @Res({ passthrough: true }) res: Response) {
    const r = await this.api.idempotent(req.partner!, cleanIdempotencyKey(idem), { id, ...body }, () => this.api.invite(req.partner!, id, body));
    res.status(r.replayed ? 200 : 201);
    if (r.replayed) res.setHeader('Idempotent-Replayed', 'true');
    return r.body;
  }

  @Post('organizations/:id/employees/import')
  async importEmployees(@Req() req: PartnerRequest, @Param('id', new LooseUuidPipe()) id: string, @Body() body: PartnerImportDto, @Headers('idempotency-key') idem: string | undefined, @Res({ passthrough: true }) res: Response) {
    const r = await this.api.idempotent(req.partner!, cleanIdempotencyKey(idem), { id, csv: body.csv }, () => this.api.importEmployees(req.partner!, id, body.csv));
    res.status(r.replayed ? 200 : 201);
    if (r.replayed) res.setHeader('Idempotent-Replayed', 'true');
    return r.body;
  }
}
