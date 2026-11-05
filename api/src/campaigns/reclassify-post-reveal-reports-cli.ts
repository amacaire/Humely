import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';

/**
 * One-off, idempotent: reports recorded AFTER the person had started the learning page — mostly the former "Signaler ce type
 * de message" button of that page — stop counting as reports, as TrackingService.reportSuspicious now does for new ones. They
 * become EXCLUDED_INTERACTION events (nothing is lost: metadata keeps what they were), and the recipient's status falls back to
 * what they really did. XP already granted is left as it is.
 * Not a migration on purpose: it uses an enum value added by migration 0088, which PostgreSQL refuses in the same transaction.
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/campaigns/reclassify-post-reveal-reports-cli.ts [--organization=<id>] [--apply]
 */

async function main() {
  const apply = process.argv.includes('--apply');
  const organizationId = process.argv.find((arg) => arg.startsWith('--organization='))?.split('=')[1];
  const scope = organizationId ? sql`and ce.organization_id = ${organizationId}` : sql``;
  const recipientScope = organizationId ? sql`and cr.campaign_id in (select id from campaigns where organization_id = ${organizationId})` : sql``;
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const db = app.get(DatabaseService).client;
    const [{ total }] = await db.execute<{ total: string }>(sql`select count(*) as total from campaign_events ce, learning_sessions ls where ce.campaign_recipient_id = ls.recipient_id and ce.event_type = 'REPORTED' and ls.started_at is not null and ce.occurred_at > ls.started_at ${scope}`);
    console.log(`${total} report(s) made after the learning page was started.`);
    if (!apply) { console.log('Dry run: nothing changed. Re-run with --apply.'); return; }
    await db.transaction(async (tx) => {
      await tx.execute(sql`update campaign_events ce set event_type = 'EXCLUDED_INTERACTION', metadata = jsonb_build_object('kind', 'REPORTED', 'reason', 'after-reveal', 'detail', 'reclassified-report-after-learning-page') from learning_sessions ls where ce.campaign_recipient_id = ls.recipient_id and ce.event_type = 'REPORTED' and ls.started_at is not null and ce.occurred_at > ls.started_at ${scope}`);
      const fixed = await tx.execute(sql`
        update campaign_recipients cr set status = case
          when exists (select 1 from campaign_events e where e.campaign_recipient_id = cr.id and e.event_type in ('CLICKED', 'VISITED', 'FORM_SUBMITTED')) then 'CLICKED'::recipient_status
          when exists (select 1 from campaign_events e where e.campaign_recipient_id = cr.id and e.event_type = 'OPENED') then 'OPENED'::recipient_status
          else 'SENT'::recipient_status end
        where cr.status = 'REPORTED'
          and not exists (select 1 from campaign_events e where e.campaign_recipient_id = cr.id and e.event_type = 'REPORTED')
          and exists (select 1 from campaign_events e where e.campaign_recipient_id = cr.id and e.event_type = 'EXCLUDED_INTERACTION' and e.metadata->>'reason' = 'after-reveal') ${recipientScope}`);
      console.log(`Reclassified. ${fixed.count ?? 0} recipient status(es) corrected.`);
    });
  } finally {
    await app.close();
  }
}

void main();
