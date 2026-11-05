import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';

/**
 * One-off, idempotent: removes the internal reference ("Référence module : HUM-…") from the start of course descriptions, which
 * employees read on their cards and in their e-mails.
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/training/clean-course-descriptions-cli.ts [--apply]
 */
const PREFIX = String.raw`^Référence module : [A-Z0-9-]+\.\s*`;

async function main() {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const db = app.get(DatabaseService).client;
    const [{ total }] = await db.execute<{ total: string }>(sql`select count(*) as total from training_modules where description ~ ${PREFIX}`);
    console.log(`${total} course description(s) start with an internal reference.`);
    if (!apply) { console.log('Dry run: nothing changed. Re-run with --apply.'); return; }
    await db.execute(sql`update training_modules set description = regexp_replace(description, ${PREFIX}, '') where description ~ ${PREFIX}`);
    console.log('Cleaned.');
  } finally {
    await app.close();
  }
}

void main();
