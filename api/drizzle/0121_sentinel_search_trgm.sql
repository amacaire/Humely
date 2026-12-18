CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "sentinel_findings_label_trgm_idx" ON "sentinel_findings" USING gin ("subject_label" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "sentinel_identities_display_trgm_idx" ON "sentinel_identities" USING gin ("display_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "sentinel_identities_principal_trgm_idx" ON "sentinel_identities" USING gin ("principal_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "sentinel_identities_account_trgm_idx" ON "sentinel_identities" USING gin ("account_name" gin_trgm_ops);