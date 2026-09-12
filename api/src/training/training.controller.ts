import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateTrainingDto } from './dto';
import { TrainingService } from './training.service';

@Controller('api/v1/training')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TrainingController {
  constructor(
    private readonly trainingService: TrainingService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.trainingService.list(this.tenantService.requireTenantId(req.user));
  }

  @Get(':id')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.trainingService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateTrainingDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const training = await this.trainingService.create(organizationId, body);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'TRAINING_CREATED',
      resourceType: 'training',
      resourceId: training.id,
    });
    return training;
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: CreateTrainingDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const training = await this.trainingService.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UPDATED', resourceType: 'training', resourceId: id });
    return training;
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.trainingService.delete(this.tenantService.requireTenantId(req.user), id);
  }
}
