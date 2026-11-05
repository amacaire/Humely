ALTER TABLE "employees" ADD COLUMN "avatar_url" text;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "reminders_enabled" boolean DEFAULT true NOT NULL;