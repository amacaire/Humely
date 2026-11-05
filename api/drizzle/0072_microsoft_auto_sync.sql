ALTER TYPE "public"."notification_type" ADD VALUE 'DIRECTORY_SYNC_ATTENTION';--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "directory_active" boolean;--> statement-breakpoint
ALTER TABLE "microsoft_connections" ADD COLUMN "auto_sync_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "microsoft_connections" ADD COLUMN "auto_sync_interval_hours" integer DEFAULT 6 NOT NULL;