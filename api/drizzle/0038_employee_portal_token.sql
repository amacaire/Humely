ALTER TABLE "employees" ADD COLUMN "portal_token_hash" text;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "portal_token_issued_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "employees_portal_token_idx" ON "employees" USING btree ("portal_token_hash");