CREATE TYPE "public"."program_pool_mode" AS ENUM('MANUAL', 'AUTO');--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "pool_mode" "program_pool_mode" DEFAULT 'MANUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "reminder_after_days" integer;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "reminder_sent_at" timestamp;