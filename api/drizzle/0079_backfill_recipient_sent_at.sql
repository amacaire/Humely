-- Successful deliveries recorded a SENT event but never stamped the recipient row (sent_at stayed NULL, status PENDING): the
-- Cyber League ("simulation sans clic", streaks), the team and pilotage report rates and the link lifetimes read that row.
-- Backfill both from the first SENT event of each recipient; a status already beyond PENDING (opened, clicked, reported…) is kept.
UPDATE "campaign_recipients" r
SET "sent_at" = s.first_sent,
    "status" = CASE WHEN r."status" = 'PENDING' THEN 'SENT'::recipient_status ELSE r."status" END
FROM (
  SELECT "campaign_recipient_id" AS id, min("occurred_at") AS first_sent
  FROM "campaign_events"
  WHERE "event_type" = 'SENT' AND "campaign_recipient_id" IS NOT NULL
  GROUP BY "campaign_recipient_id"
) s
WHERE r."id" = s.id AND r."sent_at" IS NULL;
