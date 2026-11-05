ALTER TABLE "page_templates" ADD COLUMN "slug" varchar(100);--> statement-breakpoint
ALTER TABLE "scenario_versions" ADD COLUMN "landing_page_template_id" uuid;--> statement-breakpoint
ALTER TABLE "scenario_versions" ADD COLUMN "library" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "slug" varchar(80);--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "landing_page_template_id" uuid;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "library" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "scenario_versions" ADD CONSTRAINT "scenario_versions_landing_page_template_id_page_templates_id_fk" FOREIGN KEY ("landing_page_template_id") REFERENCES "public"."page_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_landing_page_template_id_page_templates_id_fk" FOREIGN KEY ("landing_page_template_id") REFERENCES "public"."page_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "page_templates_global_slug_idx" ON "page_templates" USING btree ("slug") WHERE "page_templates"."organization_id" is null and "page_templates"."slug" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "scenarios_global_slug_idx" ON "scenarios" USING btree ("slug") WHERE "scenarios"."organization_id" is null and "scenarios"."slug" is not null;