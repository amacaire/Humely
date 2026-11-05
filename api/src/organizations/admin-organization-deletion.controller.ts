import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { OrganizationDeletionService } from './organization-deletion.service';

/** Platform-admin review queue for self-service organization-deletion requests, and the one place the
 * actual irreversible execution happens — see organization-deletion.service.ts's own doc comment for why
 * this stays a deliberate human action rather than an unattended cron on a timer. */
@Controller('api/v1/admin/organizations/deletion-requests')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminOrganizationDeletionController {
  constructor(private readonly deletion: OrganizationDeletionService) {}

  @Get()
  list() {
    return this.deletion.listPending();
  }

  @Post(':id/execute')
  async execute(@Param('id') id: string, @Req() req: Request & { user?: AuthenticatedUser }) {
    await this.deletion.executeDeletion(id, req.user!.email);
    return { ok: true };
  }
}
