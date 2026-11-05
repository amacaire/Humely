import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { BACKUPS_DIR } from '../common/storage-paths';
import { AppException } from '../common/app-exception';
import { isValidBackupFilename, parseBackupTimestamp } from './backup-filename';

const execFileAsync = promisify(execFile);
const SCRIPT_PATH = join(__dirname, '..', '..', 'scripts', 'backup-db.sh');
const DEFAULT_RETENTION_DAYS = 30;

export type BackupSummary = { filename: string; sizeBytes: number; createdAt: string };

/**
 * Runs api/scripts/backup-db.sh (pg_dump piped through gzip, see that file's own comment for exactly how)
 * on a daily schedule and on demand, and lists/serves the results to platform admins. Disabled entirely by
 * setting DATABASE_BACKUPS_ENABLED=false — the honest escape hatch for a deployment that relies on a
 * managed Postgres provider's own automatic snapshots instead (RDS, Supabase, Neon, Render…): this
 * mechanism and a managed provider's snapshots are not meant to both run blindly by default, so turning
 * this off is a deliberate, documented choice, not a silent gap — see scripts/README-backups.md.
 */
@Injectable()
export class DatabaseBackupService {
  private readonly logger = new Logger(DatabaseBackupService.name);

  private get enabled(): boolean {
    return process.env.DATABASE_BACKUPS_ENABLED !== 'false';
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async runScheduled() {
    if (!this.enabled) return;
    try {
      await this.run();
    } catch (error) {
      // A failed scheduled backup must never crash the API — but it must be loud in the logs, since
      // there is no separate monitoring/alerting in this deployment yet (see the production audit).
      this.logger.error(`Scheduled database backup failed: ${(error as Error).message}`);
    }
  }

  /** Shells out to the same script a human or a system crontab would run — one implementation, so a
   * manual run and the automatic one can never silently diverge in behavior. */
  async run(): Promise<BackupSummary> {
    if (!this.enabled) {
      throw new AppException('BACKUPS_DISABLED', 'Les sauvegardes automatiques sont désactivées (DATABASE_BACKUPS_ENABLED=false).', 409);
    }
    const env = { ...process.env, BACKUP_DIR: BACKUPS_DIR, BACKUP_RETENTION_DAYS: process.env.BACKUP_RETENTION_DAYS ?? String(DEFAULT_RETENTION_DAYS) };
    const { stdout } = await execFileAsync('bash', [SCRIPT_PATH], { env, timeout: 10 * 60 * 1000 });
    this.logger.log(stdout.trim());
    const backups = await this.list();
    const latest = backups[0];
    if (!latest) throw new AppException('BACKUP_FAILED', 'La sauvegarde ne semble pas avoir produit de fichier.', 502);
    return latest;
  }

  async list(): Promise<BackupSummary[]> {
    let entries: string[];
    try {
      entries = await readdir(BACKUPS_DIR);
    } catch {
      return []; // No backup has ever run yet — an empty list, not an error.
    }
    const summaries = await Promise.all(
      entries
        .filter(isValidBackupFilename)
        .map(async (filename) => {
          const { size } = await stat(join(BACKUPS_DIR, filename));
          const createdAt = parseBackupTimestamp(filename) ?? new Date(0);
          return { filename, sizeBytes: size, createdAt: createdAt.toISOString() };
        }),
    );
    return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Resolves a requested filename to an absolute path only if it exactly matches the closed pattern
   * backup-db.sh produces — the only thing standing between this and an arbitrary-file-read vulnerability
   * on an admin-only but still real endpoint. */
  resolvePathForDownload(filename: string): string {
    if (!isValidBackupFilename(filename)) {
      throw new AppException('INVALID_BACKUP_FILENAME', 'Nom de fichier de sauvegarde invalide.', 400);
    }
    return join(BACKUPS_DIR, filename);
  }

  async delete(filename: string): Promise<void> {
    const path = this.resolvePathForDownload(filename);
    try {
      await unlink(path);
    } catch {
      throw new AppException('BACKUP_NOT_FOUND', 'Sauvegarde introuvable.', 404);
    }
  }
}
