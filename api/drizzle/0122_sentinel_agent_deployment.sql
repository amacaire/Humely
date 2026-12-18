CREATE TABLE "sentinel_enrollment_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"label" varchar(120) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"max_uses" integer NOT NULL,
	"used_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp NOT NULL,
	"deployment_mode" varchar(20) DEFAULT 'MANUAL' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_used_at" timestamp,
	"revoked_at" timestamp,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD COLUMN "hostname" varchar(255);--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD COLUMN "machine_id_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD COLUMN "enrollment_key_id" uuid;--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD COLUMN "key_rotated_at" timestamp;--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD COLUMN "revocation_reason" varchar(40);--> statement-breakpoint
ALTER TABLE "sentinel_enrollment_keys" ADD CONSTRAINT "sentinel_enrollment_keys_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_enrollment_keys" ADD CONSTRAINT "sentinel_enrollment_keys_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_enrollment_keys" ADD CONSTRAINT "sentinel_enrollment_keys_conn_fk" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."sentinel_connections"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_enrollment_keys_token_idx" ON "sentinel_enrollment_keys" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sentinel_enrollment_keys_org_idx" ON "sentinel_enrollment_keys" USING btree ("organization_id","connection_id");--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD CONSTRAINT "sentinel_agents_enrollment_key_id_sentinel_enrollment_keys_id_fk" FOREIGN KEY ("enrollment_key_id") REFERENCES "public"."sentinel_enrollment_keys"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sentinel_agents_machine_idx" ON "sentinel_agents" USING btree ("organization_id","connection_id","machine_id_hash");