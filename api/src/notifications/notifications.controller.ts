import { Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { ListNotificationsQueryDto } from './dto';
import { NotificationsService } from './notifications.service';

type Req_ = Request & { user?: AuthenticatedUser };

// Every route here is scoped to the caller: the organisation and the person come from the session (JWT), never from the request, so a
// notification can only ever be read or changed by the person it was written for. No @RequirePermissions: there is nothing to gate beyond
// "is this a real, currently-authenticated member of this organisation", which JwtAuthGuard already establishes. A notification that is not
// the caller's — another person's, another organisation's, or nobody's — is the same 404.
@Controller('api/v1/notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly tenant: TenantService,
  ) {}

  private org(req: Req_) {
    return this.tenant.requireTenantId(req.user);
  }

  @Get()
  list(@Req() req: Req_, @Query() query: ListNotificationsQueryDto) {
    return this.notifications.list(this.org(req), req.user!.sub, query);
  }

  @Get('panel')
  panel(@Req() req: Req_) {
    return this.notifications.panel(this.org(req), req.user!.sub);
  }

  @Get('unread-count')
  unreadCount(@Req() req: Req_) {
    return this.notifications.unreadCount(this.org(req), req.user!.sub);
  }

  @Post('read-all')
  markAllRead(@Req() req: Req_) {
    return this.notifications.markAllRead(this.org(req), req.user!.sub);
  }

  @Post('archive-read')
  archiveRead(@Req() req: Req_) {
    return this.notifications.archiveRead(this.org(req), req.user!.sub);
  }

  @Post(':id/read')
  markRead(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(this.org(req), req.user!.sub, id);
  }

  @Post(':id/unread')
  markUnread(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markUnread(this.org(req), req.user!.sub, id);
  }

  @Post(':id/archive')
  archive(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.archive(this.org(req), req.user!.sub, id);
  }

  @Post(':id/restore')
  restore(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.restore(this.org(req), req.user!.sub, id);
  }
}
