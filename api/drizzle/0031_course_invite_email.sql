CREATE TYPE "public"."training_invite_status" AS ENUM('NOT_SENT', 'PENDING', 'SENT', 'FAILED');--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "invite_status" "training_invite_status" DEFAULT 'NOT_SENT' NOT NULL;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "invite_sent_at" timestamp;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "invite_error" text;