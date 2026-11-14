import { NestFactory } from '@nestjs/core';
import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module';
import { COURSE_FILES_DIR } from '../common/storage-paths';
import { DatabaseService } from '../db/database.service';

/**
 * Idempotent clean-up of course files nobody uses any more, so private storage does not grow for ever:
 *   - a file (row + bytes) that NO version of ANY course still points at, once it is older than the grace period — the author removed it from the
 *     course and nothing (a published version, a draft, the studio's undo history, which lives in the open tab only) can bring it back;
 *   - bytes on disk that no row describes (an upload interrupted between the two writes), same grace period.
 * A file used by a published version is never touched, however old: learners are assigned that version.
 * Dry run by default; --apply to delete. Not a migration: it touches files, not only rows.
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/training/purge-orphan-course-files-cli.ts [--organization=<id>] [--older-than-hours=24] [--apply]
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function main() {
  const apply = process.argv.includes('--apply');
  const organizationId = process.argv.find((arg) => arg.startsWith('--organization='))?.split('=')[1];
  const hoursArg = process.argv.find((arg) => arg.startsWith('--older-than-hours='))?.split('=')[1];
  const hours = hoursArg === undefined ? 24 : Number(hoursArg);
  if (!Number.isFinite(hours) || hours < 0) throw new Error('--older-than-hours must be a number >= 0');
  if (organizationId && !UUID.test(organizationId)) throw new Error('--organization must be a UUID');
  const cutoff = new Date(Date.now() - hours * 3_600_000);

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const db = app.get(DatabaseService).client;
    const scope = organizationId ? sql`and a.organization_id = ${organizationId}` : sql``;
    // Every file id any version (draft, published, archived) of any course still names.
    const orphans = await db.execute<{ id: string; organization_id: string | null }>(sql`
      select a.id, a.organization_id from training_assets a
      where a.created_at < ${cutoff.toISOString()} ${scope}
        and not exists (select 1 from training_versions v where v.content::text like '%' || a.id::text || '%')`);
    console.log(`${orphans.length} unused file(s) older than ${hours} h.`);

    let diskOrphans = 0;
    const known = new Set((await db.execute<{ id: string }>(sql`select id from training_assets`)).map((r) => r.id));
    const dirs = organizationId ? [organizationId] : await readdir(COURSE_FILES_DIR).catch(() => [] as string[]);
    const strays: string[] = [];
    for (const dir of dirs) {
      if (dir !== 'platform' && !UUID.test(dir)) continue;
      for (const name of await readdir(join(COURSE_FILES_DIR, dir)).catch(() => [] as string[])) {
        if (!UUID.test(name) || known.has(name)) continue;
        const info = await stat(join(COURSE_FILES_DIR, dir, name)).catch(() => null);
        if (info && info.mtime < cutoff) strays.push(join(COURSE_FILES_DIR, dir, name));
      }
    }
    diskOrphans = strays.length;
    console.log(`${diskOrphans} file(s) on disk described by no row.`);
    if (!apply) { console.log('Dry run: nothing deleted. Re-run with --apply.'); return; }

    for (const orphan of orphans) {
      await rm(join(COURSE_FILES_DIR, orphan.organization_id ?? 'platform', orphan.id), { force: true });
      await db.execute(sql`delete from training_assets where id = ${orphan.id}`);
    }
    for (const path of strays) await rm(path, { force: true });
    console.log(`Deleted ${orphans.length} unused file(s) and ${diskOrphans} stray file(s).`);
  } finally {
    await app.close();
  }
}

void main();
