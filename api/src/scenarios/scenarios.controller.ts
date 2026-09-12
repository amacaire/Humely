import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { CreateScenarioDto } from './dto';
import { ScenariosService } from './scenarios.service';

@Controller('api/v1/scenarios')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ScenariosController {
  constructor(
    private readonly scenariosService: ScenariosService,
    private readonly tenantService: TenantService,
  ) {}

  @Get()
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.scenariosService.list(this.tenantService.requireTenantId(req.user));
  }

  @Get(':id')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.scenariosService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateScenarioDto) {
    return this.scenariosService.create(this.tenantService.requireTenantId(req.user), body);
  }
}
