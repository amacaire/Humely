ALTER TABLE "campaign_recipients" ADD COLUMN "dispatched_at" timestamp;--> statement-breakpoint
-- Backfill (additive): every recipient an e-mail was already handed to SMTP for — a SENT or FAILED event, or a status past PENDING —
-- counts as dispatched, so that resuming a campaign can never send it a second time. Recipients never sent stay NULL.
UPDATE "campaign_recipients" r SET "dispatched_at" = coalesce(r."sent_at", r."created_at")
WHERE r."dispatched_at" IS NULL
  AND (r."status" <> 'PENDING' OR EXISTS (SELECT 1 FROM "campaign_events" e WHERE e."campaign_recipient_id" = r."id" AND e."event_type" IN ('SENT', 'FAILED')));
