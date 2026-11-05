CREATE TYPE "public"."training_difficulty" AS ENUM('BEGINNER', 'INTERMEDIATE', 'ADVANCED');--> statement-breakpoint
CREATE TYPE "public"."training_scope" AS ENUM('PLATFORM', 'ORGANIZATION');--> statement-breakpoint
CREATE TYPE "public"."training_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."training_version_state" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TABLE "training_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"training_id" uuid NOT NULL,
	"organization_id" uuid,
	"version_number" integer NOT NULL,
	"state" "training_version_state" DEFAULT 'DRAFT' NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"published_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "training_modules" ALTER COLUMN "duration_minutes" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "training_modules" ALTER COLUMN "duration_minutes" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "scope" "training_scope" DEFAULT 'ORGANIZATION' NOT NULL;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "slug" varchar(160);--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "thumbnail_url" text;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "difficulty" "training_difficulty";--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "status" "training_status" DEFAULT 'PUBLISHED' NOT NULL;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "published_at" timestamp;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
-- Existing rows: a module without owner is a Humely (PLATFORM) course, every existing module stays PUBLISHED (it already backs live
-- campaigns), and each gets a stable slug (accent-free title + a short id suffix, so it is unique by construction).
UPDATE "training_modules" SET
  "scope" = CASE WHEN "organization_id" IS NULL THEN 'PLATFORM'::"training_scope" ELSE 'ORGANIZATION'::"training_scope" END,
  "slug" = left(trim(both '-' from regexp_replace(lower(translate("title", 'àâäáãéèêëíìîïóòôöõúùûüçñÀÂÄÁÃÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g')), 140) || '-' || substr("id"::text, 1, 6),
  "published_at" = "created_at",
  "updated_at" = "created_at";--> statement-breakpoint
ALTER TABLE "training_modules" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "training_versions" ADD CONSTRAINT "training_versions_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_versions" ADD CONSTRAINT "training_versions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_versions" ADD CONSTRAINT "training_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "training_versions_training_number_idx" ON "training_versions" USING btree ("training_id","version_number");--> statement-breakpoint
ALTER TABLE "training_modules" ADD CONSTRAINT "training_modules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "training_modules_org_status_idx" ON "training_modules" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "training_modules_scope_status_idx" ON "training_modules" USING btree ("scope","status");--> statement-breakpoint
CREATE INDEX "training_modules_created_at_idx" ON "training_modules" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "training_modules_org_slug_idx" ON "training_modules" USING btree ("organization_id","slug") WHERE "training_modules"."organization_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "training_modules_platform_slug_idx" ON "training_modules" USING btree ("slug") WHERE "training_modules"."organization_id" is null;--> statement-breakpoint
ALTER TABLE "training_modules" ADD CONSTRAINT "training_modules_scope_owner_chk" CHECK (("training_modules"."organization_id" is null) = ("training_modules"."scope" = 'PLATFORM'));