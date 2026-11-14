ALTER TABLE "awareness_programs" ADD COLUMN "welcome_new_hires" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "risk_focus" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "invite_dispatched_at" timestamp;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "invite_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "reminder_token_hash" text;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "overdue_notified_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "awareness_program_runs_one_active_idx" ON "awareness_program_runs" USING btree ("program_id") WHERE "awareness_program_runs"."status" in ('PENDING', 'RUNNING');--> statement-breakpoint
CREATE UNIQUE INDEX "training_assignments_reminder_token_idx" ON "training_assignments" USING btree ("reminder_token_hash");