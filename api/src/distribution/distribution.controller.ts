import { Body, Controller, Delete, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { DistributionService } from './distribution.service';

class InviteResellerDto { @IsEmail() @MaxLength(255) email!: string; }
type Req_ = Request & { user?: AuthenticatedUser };

@Controller('api/v1/distribution')
@UseGuards(JwtAuthGuard)
export class DistributionController {
  constructor(private readonly distribution: DistributionService) {}

  @Get('distributor') asDistributor(@Req() req: Req_) { return this.distribution.asDistributor(req.user!.sub); }
  @Post('distributor/invitations') @HttpCode(200) @Throttle({ default: { limit: 20, ttl: 60_000 } }) invite(@Req() req: Req_, @Body() body: InviteResellerDto) { return this.distribution.invite(req.user!.sub, req.user!.email, body.email); }
  @Get('reseller') asReseller(@Req() req: Req_) { return this.distribution.asReseller(req.user!.sub, req.user!.email); }
  @Post('links/:id/accept') @HttpCode(200) accept(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.distribution.accept(req.user!.sub, req.user!.email, id); }
  @Delete('links/:id') @HttpCode(200) end(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.distribution.end(req.user!.sub, req.user!.email, id); }
}
