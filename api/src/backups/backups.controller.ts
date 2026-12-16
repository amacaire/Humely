import { Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { DatabaseBackupService } from './database-backup.service';
import { isEncryptedBackup } from './backup-filename';

/** Platform-admin only: a database dump is the single most sensitive artifact in the whole product —
 * every client organization's employee data and encrypted secrets, outside any tenant's own access
 * control. Never a tenant-scoped permission, same reasoning as stripe-webhook.controller.ts's trust
 * boundary being deliberately narrow. */
@Controller('api/v1/admin/backups')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminBackupsController {
  constructor(private readonly backups: DatabaseBackupService) {}

  @Get()
  list() {
    return this.backups.list();
  }

  @Post()
  run() {
    return this.backups.run();
  }

  @Get(':filename/download')
  download(@Param('filename') filename: string, @Res() res: Response) {
    const path = this.backups.resolvePathForDownload(filename);
    res.set('Content-Type', isEncryptedBackup(filename) ? 'application/pkcs7-mime' : 'application/gzip');
    res.set('Content-Disposition', `attachment; filename="${filename}"`);
    createReadStream(path).on('error', () => res.status(404).end()).pipe(res);
  }
}
