import { Controller, Get, Param, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { KnowledgeBaseService } from './knowledge-base.service';

// Public, unauthenticated security-awareness library for employees (who have no account in this
// product) — resolved by the organization's public slug, same trust posture as /public/simulation.
@Controller('api/v1/public/knowledge-base')
export class KnowledgeBasePublicController {
  constructor(private readonly service: KnowledgeBaseService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  list(@Query('org') org: string, @Query('category') category?: string, @Query('search') search?: string) {
    return this.service.publicList(org, { category, search });
  }

  @Get(':id')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  get(@Query('org') org: string, @Param('id') id: string) {
    return this.service.publicGet(org, id);
  }
}
