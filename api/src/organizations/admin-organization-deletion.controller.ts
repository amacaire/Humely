import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { OrganizationDeletionService } from './organization-deletion.service';

/** Platform-admin view of the pending organization-deletion requests, and a way to run a real request EARLY. The deletion itself no longer waits for anybody: once the 30 days
 * have elapsed the platform carries it out by itself, every night (organization-deletion-scheduler.service.ts) — this queue is for visibility and for the rare early execution. */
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
