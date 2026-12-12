import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';

/**
 * One-off, idempotent (audit of the Risque humain module, 2026-12-10). Until then, taking a course back from someone who had not started it
 * (DELETE /training-assignments/:id) removed the assignment but not its mirror in risk_interventions: the person kept a « Formation assignée »
 * intervention for ever (interventions list, profile). CourseLearningService.unassign now removes both in one transaction; this cleans what is stored.
 *
 * Only mirrors that are certain to be orphans are touched: source TRAINING_ASSIGNMENT, status ASSIGNED (never measured, so no outcome hangs on them),
 * and no training assignment with that id any more. A COMPLETED orphan (its assignment erased some other way) is counted, never removed.
 *
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/risk/fix-orphan-interventions-cli.ts [--organization=<id>] [--apply]
 */

async function main() {
  const apply = process.argv.includes('--apply');
  const organizationId = process.argv.find((arg) => arg.startsWith('--organization='))?.split('=')[1];
  if (organizationId !== undefined && !/^[0-9a-f-]{36}$/i.test(organizationId)) throw new Error('--organization must be an organisation id');
  const scope = organizationId ? sql`and ri.organization_id = ${organizationId}` : sql``;
  const orphan = sql`ri.source = 'TRAINING_ASSIGNMENT' and not exists (select 1 from training_assignments ta where ta.id = ri.source_id and ta.organization_id = ri.organization_id)`;
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const db = app.get(DatabaseService).client;
    const [{ removable }] = await db.execute<{ removable: string }>(sql`select count(*) as removable from risk_interventions ri where ${orphan} and ri.status = 'ASSIGNED' ${scope}`);
    const [{ kept }] = await db.execute<{ kept: string }>(sql`select count(*) as kept from risk_interventions ri where ${orphan} and ri.status <> 'ASSIGNED' ${scope}`);
    console.log(`${removable} « assigned » intervention(s) whose course was taken back (removed with --apply).`);
    console.log(`${kept} completed intervention(s) without their assignment (left as they are: they may carry a measured outcome).`);
    if (!apply) { console.log('Dry run: nothing changed. Re-run with --apply.'); return; }
    const removed = await db.execute(sql`delete from risk_interventions ri where ${orphan} and ri.status = 'ASSIGNED' ${scope}`);
    console.log(`Removed: ${removed.count ?? 0} intervention(s).`);
  } finally {
    await app.close();
  }
}

void main();
