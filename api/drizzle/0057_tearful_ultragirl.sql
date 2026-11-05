ALTER TYPE "public"."training_assignment_status" ADD VALUE 'RETAKE_REQUIRED';--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "training_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "course_email_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;