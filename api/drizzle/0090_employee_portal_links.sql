CREATE TABLE "employee_portal_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"source" varchar(20) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp
);
--> statement-breakpoint
DROP INDEX "employees_portal_token_idx";--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "launch_token_hash" text;--> statement-breakpoint
ALTER TABLE "employee_portal_links" ADD CONSTRAINT "employee_portal_links_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_portal_links" ADD CONSTRAINT "employee_portal_links_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "employee_portal_links_token_idx" ON "employee_portal_links" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "employee_portal_links_employee_idx" ON "employee_portal_links" USING btree ("employee_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "training_assignments_launch_token_idx" ON "training_assignments" USING btree ("launch_token_hash");--> statement-breakpoint
-- Links already handed out keep working: each moves to the new table, with a full lifetime from now.
INSERT INTO "employee_portal_links" ("organization_id", "employee_id", "token_hash", "source", "created_at", "expires_at")
SELECT "organization_id", "id", "portal_token_hash", 'MIGRATED', COALESCE("portal_token_issued_at", now()), now() + interval '90 days'
FROM "employees" WHERE "portal_token_hash" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "employees" DROP COLUMN "portal_token_hash";--> statement-breakpoint
ALTER TABLE "employees" DROP COLUMN "portal_token_issued_at";