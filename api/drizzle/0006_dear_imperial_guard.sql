CREATE TYPE "public"."template_status" AS ENUM('DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "scenario_tags" (
	"scenario_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "scenario_tags_scenario_id_tag_id_pk" PRIMARY KEY("scenario_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "scenario_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scenario_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" "template_status" DEFAULT 'DRAFT' NOT NULL,
	"name" varchar(255) NOT NULL,
	"category" varchar(60) NOT NULL,
	"difficulty" varchar(20) NOT NULL,
	"objective" varchar(60),
	"subject" varchar(255) NOT NULL,
	"sender_name" varchar(255) NOT NULL,
	"sender_email" varchar(255) NOT NULL,
	"body_html" text NOT NULL,
	"red_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"training_id" uuid,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"published_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(60) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "scenario_version_id" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "objective" varchar(60);--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "channel" varchar(20) DEFAULT 'EMAIL' NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "language" varchar(10) DEFAULT 'fr' NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "training_id" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "is_recommended" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "status" "template_status" DEFAULT 'PUBLISHED' NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "published_version_id" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "draft_version_id" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "updated_by" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "published_at" timestamp;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "archived_at" timestamp;--> statement-breakpoint
ALTER TABLE "scenario_tags" ADD CONSTRAINT "scenario_tags_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenario_tags" ADD CONSTRAINT "scenario_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenario_versions" ADD CONSTRAINT "scenario_versions_scenario_id_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenario_versions" ADD CONSTRAINT "scenario_versions_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenario_versions" ADD CONSTRAINT "scenario_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scenario_tags_tag_idx" ON "scenario_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE INDEX "scenario_versions_scenario_idx" ON "scenario_versions" USING btree ("scenario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scenario_versions_scenario_number_idx" ON "scenario_versions" USING btree ("scenario_id","version_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tags_name_idx" ON "tags" USING btree ("name");--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_scenario_version_id_scenario_versions_id_fk" FOREIGN KEY ("scenario_version_id") REFERENCES "public"."scenario_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_published_version_id_scenario_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."scenario_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_draft_version_id_scenario_versions_id_fk" FOREIGN KEY ("draft_version_id") REFERENCES "public"."scenario_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scenarios_org_idx" ON "scenarios" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "scenarios_status_idx" ON "scenarios" USING btree ("status");--> statement-breakpoint
-- Data backfill: every pre-existing scenario gets an immutable v1 snapshot of its current
-- content, becomes its published version, and every campaign already referencing that scenario
-- is retroactively pinned to that same v1 snapshot — establishing the immutability invariant
-- (campaigns.scenario_id set => campaigns.scenario_version_id set) for all historical data, not
-- just rows created after this migration.
INSERT INTO "scenario_versions" ("id", "scenario_id", "version_number", "status", "name", "category", "difficulty", "objective", "subject", "sender_name", "sender_email", "body_html", "red_flags", "training_id", "created_by", "created_at", "published_at")
SELECT gen_random_uuid(), "id", 1, 'PUBLISHED', "name", "category", "difficulty", "objective", "subject", "sender_name", "sender_email", "body_html", "red_flags", "training_id", "created_by", "created_at", "created_at"
FROM "scenarios";
--> statement-breakpoint
UPDATE "scenarios" s
SET "published_version_id" = v."id"
FROM "scenario_versions" v
WHERE v."scenario_id" = s."id" AND v."version_number" = 1;
--> statement-breakpoint
UPDATE "campaigns" c
SET "scenario_version_id" = v."id"
FROM "scenario_versions" v
WHERE v."scenario_id" = c."scenario_id" AND v."version_number" = 1 AND c."scenario_id" IS NOT NULL;
