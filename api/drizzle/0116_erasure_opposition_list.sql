ALTER TABLE "employees" ADD COLUMN "erased_email_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "erased_directory_hash" varchar(64);--> statement-breakpoint
CREATE INDEX "employees_erased_email_idx" ON "employees" USING btree ("organization_id","erased_email_hash") WHERE "employees"."erased_email_hash" is not null;--> statement-breakpoint
CREATE INDEX "employees_erased_directory_idx" ON "employees" USING btree ("organization_id","erased_directory_hash") WHERE "employees"."erased_directory_hash" is not null;