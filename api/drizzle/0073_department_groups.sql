ALTER TABLE "employees" ADD COLUMN "department" varchar(255);--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "department_rule" varchar(255);--> statement-breakpoint
CREATE UNIQUE INDEX "groups_org_department_rule_idx" ON "groups" USING btree ("organization_id",lower("department_rule")) WHERE "groups"."department_rule" is not null;