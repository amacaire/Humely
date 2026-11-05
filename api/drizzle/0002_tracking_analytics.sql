ALTER TYPE "public"."event_type" ADD VALUE 'QUEUED' BEFORE 'SENT';--> statement-breakpoint
ALTER TYPE "public"."event_type" ADD VALUE 'FAILED' BEFORE 'DELIVERED';--> statement-breakpoint
ALTER TYPE "public"."event_type" ADD VALUE 'VISITED' BEFORE 'REPORTED';--> statement-breakpoint
CREATE INDEX "campaign_events_campaign_type_idx" ON "campaign_events" USING btree ("campaign_id","event_type");--> statement-breakpoint
CREATE INDEX "campaign_events_recipient_type_idx" ON "campaign_events" USING btree ("campaign_recipient_id","event_type");--> statement-breakpoint
CREATE INDEX "campaign_events_org_occurred_idx" ON "campaign_events" USING btree ("organization_id","occurred_at");