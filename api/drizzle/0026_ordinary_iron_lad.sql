CREATE TYPE "public"."template_editor_mode" AS ENUM('HTML', 'VISUAL');--> statement-breakpoint
ALTER TABLE "email_templates" ADD COLUMN "editor_mode" "template_editor_mode" DEFAULT 'HTML' NOT NULL;--> statement-breakpoint
ALTER TABLE "email_templates" ADD COLUMN "blocks" jsonb;--> statement-breakpoint
ALTER TABLE "page_templates" ADD COLUMN "editor_mode" "template_editor_mode" DEFAULT 'HTML' NOT NULL;--> statement-breakpoint
ALTER TABLE "page_templates" ADD COLUMN "blocks" jsonb;