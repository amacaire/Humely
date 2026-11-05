CREATE TYPE "public"."risk_data_state" AS ENUM('NO_DATA', 'LOW_CONFIDENCE', 'MEASURED', 'HIGH_CONFIDENCE');--> statement-breakpoint
CREATE TYPE "public"."risk_intervention_status" AS ENUM('ASSIGNED', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "public"."risk_level" AS ENUM('VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH');--> statement-breakpoint
CREATE TYPE "public"."risk_momentum" AS ENUM('IMPROVING_CONSISTENTLY', 'DETERIORATING_RAPIDLY', 'STABLE', 'VOLATILE', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."risk_outcome_significance" AS ENUM('SIGNIFICANT', 'INSUFFICIENT_DATA');--> statement-breakpoint
CREATE TYPE "public"."risk_recommendation_status" AS ENUM('OPEN', 'DISMISSED', 'RESOLVED');--> statement-breakpoint
CREATE TYPE "public"."risk_run_status" AS ENUM('RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."risk_trend" AS ENUM('IMPROVING', 'STABLE', 'DETERIORATING', 'INSUFFICIENT_DATA');--> statement-breakpoint
CREATE TABLE "risk_aggregate_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"group_id" uuid,
	"calculated_on" date NOT NULL,
	"calculation_version" varchar(20) NOT NULL,
	"score" integer,
	"risk_level" "risk_level",
	"confidence" integer DEFAULT 0 NOT NULL,
	"data_state" "risk_data_state" NOT NULL,
	"trend" "risk_trend" DEFAULT 'INSUFFICIENT_DATA' NOT NULL,
	"change_30d" integer,
	"change_90d" integer,
	"user_count" integer DEFAULT 0 NOT NULL,
	"measured_count" integer DEFAULT 0 NOT NULL,
	"coverage_percent" integer DEFAULT 0 NOT NULL,
	"suppressed" boolean DEFAULT false NOT NULL,
	"distribution" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dimensions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"top_risk_drivers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"positive_drivers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rates" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"calculated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_calculation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"trigger" varchar(30) NOT NULL,
	"calculated_on" date NOT NULL,
	"calculation_version" varchar(20) NOT NULL,
	"status" "risk_run_status" DEFAULT 'RUNNING' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	"duration_ms" integer,
	"employees_processed" integer DEFAULT 0 NOT NULL,
	"employees_failed" integer DEFAULT 0 NOT NULL,
	"employees_skipped" integer DEFAULT 0 NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "risk_intervention_outcomes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"intervention_id" uuid NOT NULL,
	"before_score" integer,
	"after_score" integer,
	"risk_reduction" integer,
	"risk_reduction_percent" integer,
	"measurement_window_days" integer NOT NULL,
	"confidence" integer DEFAULT 0 NOT NULL,
	"significance" "risk_outcome_significance" NOT NULL,
	"calculation_version" varchar(20) NOT NULL,
	"measured_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_interventions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"type" varchar(40) NOT NULL,
	"source" varchar(40) NOT NULL,
	"source_id" uuid NOT NULL,
	"status" "risk_intervention_status" DEFAULT 'ASSIGNED' NOT NULL,
	"started_at" timestamp NOT NULL,
	"completed_at" timestamp,
	"before_score" integer,
	"before_confidence" integer,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"group_id" uuid,
	"scope" varchar(20) NOT NULL,
	"rule_code" varchar(60) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"reason" text NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"action" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"expected_outcome" text DEFAULT '' NOT NULL,
	"status" "risk_recommendation_status" DEFAULT 'OPEN' NOT NULL,
	"calculation_version" varchar(20) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"closed_at" timestamp,
	"closed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "risk_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"calculated_on" date NOT NULL,
	"calculation_version" varchar(20) NOT NULL,
	"score" integer,
	"risk_level" "risk_level",
	"confidence" integer DEFAULT 0 NOT NULL,
	"data_state" "risk_data_state" NOT NULL,
	"data_quality" varchar(10) DEFAULT 'LOW' NOT NULL,
	"trend" "risk_trend" DEFAULT 'INSUFFICIENT_DATA' NOT NULL,
	"trend_change" integer,
	"previous_score" integer,
	"momentum" "risk_momentum" DEFAULT 'UNKNOWN' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"dimensions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"factors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"positive_signals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"features" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"next_action" jsonb,
	"exposure_count" integer DEFAULT 0 NOT NULL,
	"last_exposure_at" timestamp,
	"period_start" timestamp NOT NULL,
	"period_end" timestamp NOT NULL,
	"calculated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "risk_aggregate_snapshots" ADD CONSTRAINT "risk_aggregate_snapshots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_aggregate_snapshots" ADD CONSTRAINT "risk_aggregate_snapshots_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_calculation_runs" ADD CONSTRAINT "risk_calculation_runs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_intervention_outcomes" ADD CONSTRAINT "risk_intervention_outcomes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_intervention_outcomes" ADD CONSTRAINT "risk_intervention_outcomes_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_intervention_outcomes" ADD CONSTRAINT "risk_intervention_outcomes_intervention_id_risk_interventions_id_fk" FOREIGN KEY ("intervention_id") REFERENCES "public"."risk_interventions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_interventions" ADD CONSTRAINT "risk_interventions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_interventions" ADD CONSTRAINT "risk_interventions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_recommendations" ADD CONSTRAINT "risk_recommendations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_recommendations" ADD CONSTRAINT "risk_recommendations_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_recommendations" ADD CONSTRAINT "risk_recommendations_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_snapshots" ADD CONSTRAINT "risk_snapshots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_snapshots" ADD CONSTRAINT "risk_snapshots_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "risk_agg_org_unique_idx" ON "risk_aggregate_snapshots" USING btree ("organization_id","calculated_on","calculation_version") WHERE group_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX "risk_agg_group_unique_idx" ON "risk_aggregate_snapshots" USING btree ("organization_id","group_id","calculated_on","calculation_version") WHERE group_id is not null;--> statement-breakpoint
CREATE INDEX "risk_agg_org_day_idx" ON "risk_aggregate_snapshots" USING btree ("organization_id","calculated_on");--> statement-breakpoint
CREATE INDEX "risk_runs_org_started_idx" ON "risk_calculation_runs" USING btree ("organization_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_outcomes_intervention_idx" ON "risk_intervention_outcomes" USING btree ("intervention_id","calculation_version");--> statement-breakpoint
CREATE INDEX "risk_outcomes_org_measured_idx" ON "risk_intervention_outcomes" USING btree ("organization_id","measured_at");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_interventions_source_idx" ON "risk_interventions" USING btree ("organization_id","source","source_id");--> statement-breakpoint
CREATE INDEX "risk_interventions_org_employee_idx" ON "risk_interventions" USING btree ("organization_id","employee_id");--> statement-breakpoint
CREATE INDEX "risk_interventions_org_status_idx" ON "risk_interventions" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "risk_recommendations_org_status_idx" ON "risk_recommendations" USING btree ("organization_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_recommendations_open_org_idx" ON "risk_recommendations" USING btree ("organization_id","rule_code") WHERE status = 'OPEN' and group_id is null;--> statement-breakpoint
CREATE UNIQUE INDEX "risk_recommendations_open_group_idx" ON "risk_recommendations" USING btree ("organization_id","group_id","rule_code") WHERE status = 'OPEN' and group_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "risk_snapshots_unique_idx" ON "risk_snapshots" USING btree ("organization_id","employee_id","calculated_on","calculation_version");--> statement-breakpoint
CREATE INDEX "risk_snapshots_org_day_idx" ON "risk_snapshots" USING btree ("organization_id","calculated_on");--> statement-breakpoint
CREATE INDEX "risk_snapshots_org_level_idx" ON "risk_snapshots" USING btree ("organization_id","risk_level");--> statement-breakpoint
CREATE INDEX "risk_snapshots_org_score_idx" ON "risk_snapshots" USING btree ("organization_id","score");--> statement-breakpoint
CREATE INDEX "campaign_recipients_employee_idx" ON "campaign_recipients" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "training_assignments_org_employee_idx" ON "training_assignments" USING btree ("organization_id","employee_id");