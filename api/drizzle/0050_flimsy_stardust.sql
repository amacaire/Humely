ALTER TABLE "microsoft_connections" DROP CONSTRAINT "microsoft_connections_organization_id_unique";--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "job_title" varchar(255);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "company" varchar(255);--> statement-breakpoint
ALTER TABLE "microsoft_sync_jobs" ADD COLUMN "kind" varchar(20) DEFAULT 'SYNC' NOT NULL;--> statement-breakpoint
ALTER TABLE "microsoft_sync_jobs" ADD COLUMN "payload" jsonb DEFAULT '{}'::jsonb NOT NULL;