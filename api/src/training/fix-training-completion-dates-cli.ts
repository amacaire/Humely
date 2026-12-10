import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';

/**
 * One-off, idempotent (audit of the Formation module, 2026-12-10). Until then, finishing a FAILED attempt wrote the assignment's completion date:
 * a course still to retake carried a "completed on" date, and once passed it kept the date of the failed attempt (certificate, monthly trend,
 * period figures). CourseLearningService.complete no longer does it (course-scoring.ts#completionTransition); this cleans what is already stored.
 *
 *   1. Assignments still to retake (RETAKE_REQUIRED) lose their completion date — certain: they are not completed.        → corrected with --apply
 *   2. Completed assignments whose date is that of an attempt scoring below their best one and followed by a later attempt — the date MAY be the
 *      failed one's, but the passing bar of the time is unknown (an attempt at 60 % may have passed a 50 % bar).                → counted only
 *
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/training/fix-training-completion-dates-cli.ts [--organization=<id>] [--apply]
 */

async function main() {
  const apply = process.argv.includes('--apply');
  const organizationId = process.argv.find((arg) => arg.startsWith('--organization='))?.split('=')[1];
  if (organizationId !== undefined && !/^[0-9a-f-]{36}$/i.test(organizationId)) throw new Error('--organization must be an organisation id');
  const scope = organizationId ? sql`and a.organization_id = ${organizationId}` : sql``;
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const db = app.get(DatabaseService).client;
    const [{ total }] = await db.execute<{ total: string }>(sql`select count(*) as total from training_assignments a where a.status = 'RETAKE_REQUIRED' and a.completed_at is not null ${scope}`);
    const [{ candidates }] = await db.execute<{ candidates: string }>(sql`
      select count(*) as candidates from training_assignments a
      where a.status = 'COMPLETED' and a.version_id is not null ${scope}
        and exists (
          select 1 from training_attempts t
          where t.assignment_id = a.id and t.completed_at is not null and abs(extract(epoch from (t.completed_at - a.completed_at))) < 1
            and coalesce(t.score, 0) < coalesce(a.score, 0)
            and exists (select 1 from training_attempts later where later.assignment_id = a.id and later.completed_at > t.completed_at))`);
    console.log(`${total} assignment(s) still to retake that carry a completion date (corrected with --apply).`);
    console.log(`${candidates} completed assignment(s) whose date may be a failed attempt's (left as they are: review by hand).`);
    if (!apply) { console.log('Dry run: nothing changed. Re-run with --apply.'); return; }
    const fixed = await db.execute(sql`update training_assignments a set completed_at = null where a.status = 'RETAKE_REQUIRED' and a.completed_at is not null ${scope}`);
    console.log(`Corrected: ${fixed.count ?? 0} assignment(s).`);
  } finally {
    await app.close();
  }
}

void main();
