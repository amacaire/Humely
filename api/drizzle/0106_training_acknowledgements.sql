CREATE TABLE "training_acknowledgements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"training_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"item_id" varchar(80) NOT NULL,
	"statement_digest" varchar(64) NOT NULL,
	"acknowledged_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "training_acknowledgements" ADD CONSTRAINT "training_acknowledgements_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_acknowledgements" ADD CONSTRAINT "training_acknowledgements_assignment_id_training_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."training_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_acknowledgements" ADD CONSTRAINT "training_acknowledgements_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_acknowledgements" ADD CONSTRAINT "training_acknowledgements_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_acknowledgements" ADD CONSTRAINT "training_acknowledgements_version_id_training_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."training_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "training_acknowledgements_assignment_item_idx" ON "training_acknowledgements" USING btree ("assignment_id","item_id");--> statement-breakpoint
CREATE INDEX "training_acknowledgements_org_training_idx" ON "training_acknowledgements" USING btree ("organization_id","training_id");