import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateTrainingDto } from './dto';
import { TrainingService } from './training.service';

@Controller('api/v1/training')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
@RequireModule('TRAINING')
export class TrainingController {
  constructor(
    private readonly trainingService: TrainingService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('training.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.trainingService.list(this.tenantService.requireTenantId(req.user));
  }

  @Get(':id')
  @RequirePermissions('training.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    return this.trainingService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Patch(':id')
  @RequirePermissions('training.edit')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string, @Body() body: CreateTrainingDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const training = await this.trainingService.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UPDATED', resourceType: 'training', resourceId: id });
    return training;
  }

  @Delete(':id')
  @RequirePermissions('training.delete')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.archive(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_ARCHIVED', resourceType: 'training', resourceId: id });
    return result;
  }
}
