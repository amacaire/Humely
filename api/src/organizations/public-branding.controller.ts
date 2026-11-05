import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { BrandingService } from './branding.service';

/** The organisation's logo for employee-facing pages (no account). Only the image itself: nothing else about the organisation. */
@Controller('api/v1/public/branding')
export class PublicBrandingController {
  constructor(private readonly branding: BrandingService) {}

  @Get(':organizationId/logo')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async logo(@Param('organizationId', new LooseUuidPipe()) organizationId: string, @Res() res: Response) {
    const logo = await this.branding.logo(organizationId);
    if (!logo) throw new NotFoundException('Aucun logo.');
    res.set('Content-Type', logo.mime);
    res.set('Cache-Control', 'public, max-age=86400');
    res.set('ETag', `"${logo.version}"`);
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(logo.bytes);
  }
}
