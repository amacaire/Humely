ALTER TYPE "public"."notification_type" ADD VALUE 'CAMPAIGN_REPORT_READY';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'CAMPAIGN_FAILED';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'PROGRAM_RUN_FAILED';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'SENTINEL_ATTENTION';--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "archived_at" timestamp;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "group_key" varchar(255);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "event_count" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "notifications_user_updated_idx" ON "notifications" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "notifications_org_idx" ON "notifications" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_open_group_idx" ON "notifications" USING btree ("user_id","group_key") WHERE "notifications"."group_key" is not null and "notifications"."archived_at" is null;
--> statement-breakpoint
-- Existing notifications were all "created = last updated": the list is now ordered by updated_at.
UPDATE "notifications" SET "updated_at" = "created_at";
