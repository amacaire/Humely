CREATE TABLE "employee_exposure_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"email_hash" varchar(64) NOT NULL,
	"status" varchar(12) NOT NULL,
	"breach_count" integer,
	"level" varchar(10),
	"score" integer,
	"services" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"passwords" jsonb,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" varchar(40),
	"checked_at" timestamp DEFAULT now() NOT NULL,
	"next_check_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "exposure_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "employee_exposure_checks" ADD CONSTRAINT "employee_exposure_checks_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_exposure_checks" ADD CONSTRAINT "employee_exposure_checks_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "employee_exposure_checks_employee_idx" ON "employee_exposure_checks" USING btree ("organization_id","employee_id");--> statement-breakpoint
CREATE INDEX "employee_exposure_checks_org_level_idx" ON "employee_exposure_checks" USING btree ("organization_id","status","level");--> statement-breakpoint
CREATE INDEX "employee_exposure_checks_next_idx" ON "employee_exposure_checks" USING btree ("organization_id","next_check_at");