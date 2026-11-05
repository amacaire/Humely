import { Body, Controller, Delete, Get, HttpCode, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { SaveMyTourDto, SetAvatarDto, UpdateMeDto, UpdateMyNotificationPreferencesDto, UpdateMyPreferencesDto } from './dto';
import { MeService } from './me.service';

/**
 * Personal account settings — everything here is scoped by `req.user.sub` (the caller's own id
 * from the JWT) alone. No organization permission is required to read or change one's own name,
 * preferences or notification settings: `JwtAuthGuard` (being signed in) is the only gate, and
 * there is deliberately no `:id` route parameter for any of this — nothing here can name another
 * account to act on. Never confuse with `/organizations/me` (the CURRENT ORGANIZATION's own
 * settings, gated by `organization.settings.manage`) — see docs/architecture/settings.md.
 */
@Controller('api/v1/me')
@UseGuards(JwtAuthGuard)
export class MeController {
  constructor(
    private readonly service: MeService,
    private readonly tenantService: TenantService,
  ) {}

  @Get()
  getProfile(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.service.getProfile(req.user!.sub, this.tenantService.requireTenantId(req.user));
  }

  @Put()
  updateProfile(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdateMeDto) {
    return this.service.updateProfile(req.user!.sub, body, req.user!.email);
  }

  @Put('avatar')
  setAvatar(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SetAvatarDto) {
    return this.service.setAvatar(req.user!.sub, body.dataUrl, req.user!.email);
  }

  @Delete('avatar')
  @HttpCode(200)
  clearAvatar(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.service.clearAvatar(req.user!.sub, req.user!.email);
  }

  @Get('preferences')
  getPreferences(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.service.getPreferences(req.user!.sub);
  }

  @Put('preferences')
  updatePreferences(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdateMyPreferencesDto) {
    return this.service.updatePreferences(req.user!.sub, body);
  }

  @Get('tour')
  getTour(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.service.getTour(req.user!.sub);
  }

  @Put('tour')
  saveTour(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SaveMyTourDto) {
    return this.service.saveTour(req.user!.sub, body);
  }

  @Get('notifications')
  getNotificationPreferences(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.service.getNotificationPreferences(req.user!.sub);
  }

  @Put('notifications')
  updateNotificationPreferences(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdateMyNotificationPreferencesDto) {
    return this.service.updateNotificationPreferences(req.user!.sub, body);
  }
}
