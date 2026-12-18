ALTER TABLE "sentinel_findings" ADD COLUMN "exception_reason" varchar(500);--> statement-breakpoint
ALTER TABLE "sentinel_findings" ADD COLUMN "exception_by" varchar(320);--> statement-breakpoint
ALTER TABLE "sentinel_findings" ADD COLUMN "exception_at" timestamp;--> statement-breakpoint
ALTER TABLE "sentinel_findings" ADD COLUMN "exception_until" timestamp;