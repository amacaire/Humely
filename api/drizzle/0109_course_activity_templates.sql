CREATE TYPE "public"."activity_template_status" AS ENUM('DRAFT', 'PUBLISHED', 'RETIRED');--> statement-breakpoint
CREATE TABLE "course_activity_instances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"training_id" uuid NOT NULL,
	"template_id" uuid,
	"template_version" integer NOT NULL,
	"fingerprint" varchar(64) NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_activity_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" varchar(30) NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"objective" text DEFAULT '' NOT NULL,
	"category" varchar(100) DEFAULT 'Sécurité générale' NOT NULL,
	"difficulty" "training_difficulty",
	"duration_minutes" integer,
	"status" "activity_template_status" DEFAULT 'DRAFT' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"content" jsonb NOT NULL,
	"parameters" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"published_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "course_activity_instances" ADD CONSTRAINT "course_activity_instances_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_activity_instances" ADD CONSTRAINT "course_activity_instances_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_activity_instances" ADD CONSTRAINT "course_activity_instances_template_id_course_activity_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."course_activity_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_activity_instances" ADD CONSTRAINT "course_activity_instances_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_activity_templates" ADD CONSTRAINT "course_activity_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_activity_instances_training_fp_idx" ON "course_activity_instances" USING btree ("training_id","fingerprint");--> statement-breakpoint
CREATE INDEX "course_activity_templates_status_idx" ON "course_activity_templates" USING btree ("status","kind");