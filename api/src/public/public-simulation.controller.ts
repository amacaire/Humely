import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsArray, IsInt } from 'class-validator';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { TrackingService } from '../campaigns/tracking.service';

class SubmitQuizDto {
  @IsArray()
  @IsInt({ each: true })
  answers!: number[];
}

/** Public, unauthenticated JSON API backing the pedagogical /s/:token landing page. Never returns organization/employee/campaign IDs. */
@Controller('api/v1/public/simulation')
@UseGuards(ThrottlerGuard)
export class PublicSimulationController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  getSimulation(@Param('token') token: string) {
    return this.trackingService.getSimulationView(token);
  }

  @Post(':token/report')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  report(@Param('token') token: string) {
    return this.trackingService.reportSuspicious(token);
  }

  @Post(':token/quiz')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  submitQuiz(@Param('token') token: string, @Body() body: SubmitQuizDto) {
    return this.trackingService.submitQuiz(token, body.answers);
  }
}
