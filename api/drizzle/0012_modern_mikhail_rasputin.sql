ALTER TABLE "email_templates" ADD COLUMN "language" varchar(5) DEFAULT 'fr' NOT NULL;--> statement-breakpoint
ALTER TABLE "email_templates" ADD COLUMN "translation_of_id" uuid;--> statement-breakpoint
ALTER TABLE "page_templates" ADD COLUMN "language" varchar(5) DEFAULT 'fr' NOT NULL;--> statement-breakpoint
ALTER TABLE "page_templates" ADD COLUMN "translation_of_id" uuid;--> statement-breakpoint
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_translation_of_id_email_templates_id_fk" FOREIGN KEY ("translation_of_id") REFERENCES "public"."email_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_templates" ADD CONSTRAINT "page_templates_translation_of_id_page_templates_id_fk" FOREIGN KEY ("translation_of_id") REFERENCES "public"."page_templates"("id") ON DELETE set null ON UPDATE no action;