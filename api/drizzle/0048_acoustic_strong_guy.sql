CREATE TABLE "microsoft_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"tenant_id" varchar(64) NOT NULL,
	"tenant_name" varchar(255),
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"sync_status" varchar(20) DEFAULT 'IDLE' NOT NULL,
	"sync_started_at" timestamp,
	"last_sync_at" timestamp,
	"last_sync_status" varchar(20),
	"last_sync_error_code" varchar(60),
	"connected_by" uuid,
	"connected_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "microsoft_connections_organization_id_unique" UNIQUE("organization_id")
);
--> statement-breakpoint
CREATE TABLE "microsoft_sync_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'QUEUED' NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_code" varchar(60),
	"created_by" uuid,
	"started_at" timestamp,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"organization_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"provider" varchar(30) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "source" varchar(20) DEFAULT 'MANUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "external_provider" varchar(30);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "external_id" varchar(120);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "external_tenant_id" varchar(64);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "last_synced_at" timestamp;--> statement-breakpoint
ALTER TABLE "microsoft_connections" ADD CONSTRAINT "microsoft_connections_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "microsoft_connections" ADD CONSTRAINT "microsoft_connections_connected_by_users_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "microsoft_sync_jobs" ADD CONSTRAINT "microsoft_sync_jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "microsoft_sync_jobs" ADD CONSTRAINT "microsoft_sync_jobs_connection_id_microsoft_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."microsoft_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "microsoft_sync_jobs" ADD CONSTRAINT "microsoft_sync_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "microsoft_connections_active_tenant_idx" ON "microsoft_connections" USING btree ("tenant_id") WHERE "microsoft_connections"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "microsoft_sync_jobs_org_idx" ON "microsoft_sync_jobs" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_states_token_hash_idx" ON "oauth_states" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "employees_org_external_idx" ON "employees" USING btree ("organization_id","external_provider","external_id") WHERE "employees"."external_id" is not null;