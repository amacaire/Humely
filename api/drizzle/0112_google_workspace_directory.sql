CREATE TABLE "google_workspace_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"customer_id" varchar(64) NOT NULL,
	"domain" varchar(255) NOT NULL,
	"authorized_email" varchar(255),
	"refresh_token_encrypted" text,
	"granted_scopes" text,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"auth_status" varchar(20) DEFAULT 'OK' NOT NULL,
	"sync_status" varchar(20) DEFAULT 'IDLE' NOT NULL,
	"sync_started_at" timestamp,
	"last_sync_at" timestamp,
	"last_sync_status" varchar(20),
	"last_sync_error_code" varchar(60),
	"auto_sync_enabled" boolean DEFAULT true NOT NULL,
	"auto_sync_interval_hours" integer DEFAULT 6 NOT NULL,
	"connected_by" uuid,
	"connected_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "google_workspace_sync_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"kind" varchar(20) DEFAULT 'SYNC' NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(20) DEFAULT 'QUEUED' NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_code" varchar(60),
	"created_by" uuid,
	"started_at" timestamp,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "oauth_states" ALTER COLUMN "expected_tenant_id" SET DATA TYPE varchar(255);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "org_unit_path" varchar(255);--> statement-breakpoint
ALTER TABLE "google_workspace_connections" ADD CONSTRAINT "google_workspace_connections_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_workspace_connections" ADD CONSTRAINT "google_workspace_connections_connected_by_users_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_workspace_sync_jobs" ADD CONSTRAINT "google_workspace_sync_jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_workspace_sync_jobs" ADD CONSTRAINT "google_workspace_sync_jobs_connection_id_google_workspace_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."google_workspace_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_workspace_sync_jobs" ADD CONSTRAINT "google_workspace_sync_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "google_workspace_connections_active_customer_idx" ON "google_workspace_connections" USING btree ("customer_id") WHERE "google_workspace_connections"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "google_workspace_connections_org_idx" ON "google_workspace_connections" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "google_workspace_sync_jobs_org_idx" ON "google_workspace_sync_jobs" USING btree ("organization_id","created_at");