import { Controller, Get, HttpCode, Param } from '@nestjs/common';
import { CampaignsService } from './campaigns.service';

@Controller('api/v1/tracking')
export class TrackingController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get(':trackingToken/:eventType')
  @HttpCode(204)
  async track(
    @Param('trackingToken') trackingToken: string,
    @Param('eventType') eventType: string,
  ) {
    if (eventType === 'open' || eventType === 'click' || eventType === 'report') {
      await this.campaignsService.recordEvent(trackingToken, eventType);
    }
  }
}