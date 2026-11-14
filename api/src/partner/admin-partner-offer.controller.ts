import { Body, Controller, Delete, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { PartnerOfferService } from '../portfolio/partner-offer.service';
import type { AuthenticatedUser } from '../tenant/tenant.service';

class SaveOfferDto {
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(3) currency?: string;
  @IsArray() tiers!: unknown[];
  @IsString() @MaxLength(20_000) terms!: string;
  @IsBoolean() selfServiceEnabled!: boolean;
  /** What the tiers count: billable clients (default) or billable collaborators across the reseller's clients. */
  @IsOptional() @IsIn(['CLIENTS', 'COLLABORATORS']) tierBasis?: 'CLIENTS' | 'COLLABORATORS';
  /** Whether a reseller may be billed wholesale for the clients it assigns to partner billing. Off until the platform decides. */
  @IsOptional() @IsBoolean() wholesaleEnabled?: boolean;
}

/** The partner offer, set by the platform: the volume grid (nothing is invented — it stays empty until the platform defines it) and the terms. */
@Controller('api/v1/admin/partner-offer')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminPartnerOfferController {
  constructor(private readonly offers: PartnerOfferService) {}

  @Get() get() { return this.offers.adminGet(); }
  @Put('draft') saveDraft(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SaveOfferDto) { return this.offers.adminSaveDraft(req.user!.email, body); }
  @Post('publish') @HttpCode(200) publish(@Req() req: Request & { user?: AuthenticatedUser }) { return this.offers.adminPublish(req.user!.email); }
  @Delete('published') @HttpCode(200) unpublish(@Req() req: Request & { user?: AuthenticatedUser }) { return this.offers.adminUnpublish(req.user!.email); }
}
