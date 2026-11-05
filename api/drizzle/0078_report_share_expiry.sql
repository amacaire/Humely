ALTER TABLE "campaigns" ADD COLUMN "report_share_expires_at" timestamp;--> statement-breakpoint
-- Links created before expiry existed: 30 days after their creation, but never less than 7 days from now — so nobody's link
-- stops working the moment this ships. Timestamps are UTC wall-clock (timestamp without time zone).
UPDATE "campaigns" SET "report_share_expires_at" = greatest("report_share_created_at" + interval '30 days', (now() at time zone 'UTC') + interval '7 days') WHERE "report_share_token_hash" IS NOT NULL;
