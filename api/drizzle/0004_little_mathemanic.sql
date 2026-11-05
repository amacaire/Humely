CREATE TYPE "public"."program_audience_type" AS ENUM('ALL_EMPLOYEES', 'GROUP');--> statement-breakpoint
CREATE TYPE "public"."program_frequency" AS ENUM('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'QUARTERLY');--> statement-breakpoint
CREATE TYPE "public"."program_mode" AS ENUM('MANUAL_APPROVAL', 'AUTOMATIC');--> statement-breakpoint
CREATE TYPE "public"."program_run_status" AS ENUM('PENDING', 'PLANNED', 'RUNNING', 'COMPLETED', 'SKIPPED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."program_status" AS ENUM('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."program_training_strategy" AS ENUM('AFTER_INTERACTION', 'ALWAYS', 'NONE');--> statement-breakpoint
CREATE TABLE "awareness_program_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"status" "program_run_status" DEFAULT 'PENDING' NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"started_at" timestamp,
	"completed_at" timestamp,
	"campaign_id" uuid,
	"selected_scenario_id" uuid,
	"selected_training_id" uuid,
	"target_count" integer DEFAULT 0 NOT NULL,
	"decision_context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "awareness_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" "program_status" DEFAULT 'DRAFT' NOT NULL,
	"mode" "program_mode" DEFAULT 'MANUAL_APPROVAL' NOT NULL,
	"objective" varchar(60) DEFAULT 'RAISE_AWARENESS' NOT NULL,
	"frequency" "program_frequency" DEFAULT 'MONTHLY' NOT NULL,
	"timezone" varchar(60) DEFAULT 'Europe/Paris' NOT NULL,
	"run_hour" integer DEFAULT 9 NOT NULL,
	"start_at" timestamp NOT NULL,
	"next_run_at" timestamp,
	"last_run_at" timestamp,
	"audience_type" "program_audience_type" DEFAULT 'ALL_EMPLOYEES' NOT NULL,
	"group_id" uuid,
	"training_strategy" "program_training_strategy" DEFAULT 'AFTER_INTERACTION' NOT NULL,
	"current_difficulty" varchar(20) DEFAULT 'EASY' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"paused_at" timestamp,
	"completed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "awareness_program_runs" ADD CONSTRAINT "awareness_program_runs_program_id_awareness_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."awareness_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_runs" ADD CONSTRAINT "awareness_program_runs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_runs" ADD CONSTRAINT "awareness_program_runs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_runs" ADD CONSTRAINT "awareness_program_runs_selected_scenario_id_scenarios_id_fk" FOREIGN KEY ("selected_scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_runs" ADD CONSTRAINT "awareness_program_runs_selected_training_id_training_modules_id_fk" FOREIGN KEY ("selected_training_id") REFERENCES "public"."training_modules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD CONSTRAINT "awareness_programs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD CONSTRAINT "awareness_programs_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD CONSTRAINT "awareness_programs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "awareness_program_runs_program_idx" ON "awareness_program_runs" USING btree ("program_id");--> statement-breakpoint
CREATE INDEX "awareness_program_runs_org_idx" ON "awareness_program_runs" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "awareness_program_runs_status_idx" ON "awareness_program_runs" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "awareness_program_runs_program_scheduled_idx" ON "awareness_program_runs" USING btree ("program_id","scheduled_at");--> statement-breakpoint
CREATE INDEX "awareness_programs_org_idx" ON "awareness_programs" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "awareness_programs_org_status_idx" ON "awareness_programs" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "awareness_programs_next_run_idx" ON "awareness_programs" USING btree ("next_run_at");