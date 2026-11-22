import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { LibraryService } from './library.service';

/** Customer-facing view of the Humely template library (published platform templates only). */
@Controller('api/v1/library')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Get('templates')
  @RequirePermissions('templates.view')
  list() {
    return this.library.list();
  }

  @Get('templates/:id/thumbnail')
  @RequirePermissions('templates.view')
  thumbnail(@Param('id', new LooseUuidPipe()) id: string, @Query('view') view?: string) {
    return this.library.thumbnail(id, view === 'email' ? 'email' : 'landing');
  }

  @Get('templates/:id/preview')
  @RequirePermissions('templates.view')
  preview(@Param('id', new LooseUuidPipe()) id: string) {
    return this.library.preview(id);
  }
}
