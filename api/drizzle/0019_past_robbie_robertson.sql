CREATE TABLE "challenge_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"challenge_id" uuid NOT NULL,
	"period_key" varchar(20) DEFAULT 'ONCE' NOT NULL,
	"definition" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"progress" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(12) DEFAULT 'ACTIVE' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"badge_id" uuid NOT NULL,
	"tier" varchar(12) DEFAULT 'BASE' NOT NULL,
	"unlocked_at" timestamp DEFAULT now() NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gamification_activity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid,
	"user_id" uuid,
	"type" varchar(40) NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gamification_badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(60) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"icon" varchar(40) DEFAULT 'award' NOT NULL,
	"category" varchar(30) NOT NULL,
	"rarity" varchar(20) DEFAULT 'COMMON' NOT NULL,
	"tiers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"criteria" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"xp_reward" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "gamification_badges_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "gamification_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"slug" varchar(60) NOT NULL,
	"title" varchar(160) NOT NULL,
	"description" text NOT NULL,
	"kind" varchar(12) DEFAULT 'ONE_OFF' NOT NULL,
	"objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"xp_reward" integer DEFAULT 0 NOT NULL,
	"badge_slug" varchar(60),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gamification_profiles" (
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"total_xp" integer DEFAULT 0 NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"streak_current" integer DEFAULT 0 NOT NULL,
	"streak_best" integer DEFAULT 0 NOT NULL,
	"last_activity_at" timestamp,
	"reconciled_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "gamification_profiles_organization_id_employee_id_pk" PRIMARY KEY("organization_id","employee_id")
);
--> statement-breakpoint
CREATE TABLE "gamification_xp_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"event_type" varchar(40) NOT NULL,
	"source_type" varchar(30) NOT NULL,
	"source_id" varchar(80) NOT NULL,
	"xp_amount" integer NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "gamification_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "challenge_progress" ADD CONSTRAINT "challenge_progress_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_progress" ADD CONSTRAINT "challenge_progress_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_progress" ADD CONSTRAINT "challenge_progress_challenge_id_gamification_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."gamification_challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_badges" ADD CONSTRAINT "employee_badges_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_badges" ADD CONSTRAINT "employee_badges_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_badges" ADD CONSTRAINT "employee_badges_badge_id_gamification_badges_id_fk" FOREIGN KEY ("badge_id") REFERENCES "public"."gamification_badges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_activity_events" ADD CONSTRAINT "gamification_activity_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_activity_events" ADD CONSTRAINT "gamification_activity_events_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_activity_events" ADD CONSTRAINT "gamification_activity_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_challenges" ADD CONSTRAINT "gamification_challenges_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_profiles" ADD CONSTRAINT "gamification_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_profiles" ADD CONSTRAINT "gamification_profiles_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_xp_events" ADD CONSTRAINT "gamification_xp_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_xp_events" ADD CONSTRAINT "gamification_xp_events_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_progress_unique_idx" ON "challenge_progress" USING btree ("employee_id","challenge_id","period_key");--> statement-breakpoint
CREATE INDEX "challenge_progress_org_status_idx" ON "challenge_progress" USING btree ("organization_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_badges_unique_idx" ON "employee_badges" USING btree ("employee_id","badge_id","tier");--> statement-breakpoint
CREATE INDEX "employee_badges_org_time_idx" ON "employee_badges" USING btree ("organization_id","unlocked_at");--> statement-breakpoint
CREATE INDEX "gamification_activity_org_time_idx" ON "gamification_activity_events" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "gamification_challenges_global_slug_idx" ON "gamification_challenges" USING btree ("slug") WHERE "gamification_challenges"."organization_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "gamification_challenges_org_slug_idx" ON "gamification_challenges" USING btree ("organization_id","slug") WHERE "gamification_challenges"."organization_id" is not null;--> statement-breakpoint
CREATE INDEX "gamification_profiles_org_xp_idx" ON "gamification_profiles" USING btree ("organization_id","total_xp");--> statement-breakpoint
CREATE UNIQUE INDEX "gamification_xp_events_idem_idx" ON "gamification_xp_events" USING btree ("organization_id","employee_id","event_type","source_type","source_id");--> statement-breakpoint
CREATE INDEX "gamification_xp_events_org_time_idx" ON "gamification_xp_events" USING btree ("organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "gamification_xp_events_employee_time_idx" ON "gamification_xp_events" USING btree ("organization_id","employee_id","occurred_at");