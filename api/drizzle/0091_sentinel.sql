ALTER TYPE "public"."product_module" ADD VALUE 'SENTINEL';--> statement-breakpoint
CREATE TABLE "sentinel_agent_chunks" (
	"organization_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sentinel_agent_chunks_run_id_seq_pk" PRIMARY KEY("run_id","seq")
);
--> statement-breakpoint
CREATE TABLE "sentinel_agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"status" varchar(20) DEFAULT 'PENDING' NOT NULL,
	"enrollment_token_hash" varchar(64),
	"enrollment_expires_at" timestamp,
	"secret_encrypted" text,
	"enrolled_at" timestamp,
	"last_request_ts" varchar(20),
	"last_seen_at" timestamp,
	"agent_version" varchar(40),
	"health" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"label" varchar(255) NOT NULL,
	"status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
	"tenant_id" varchar(64),
	"domain_name" varchar(255),
	"granted_permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"coverage" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"posture" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sync_status" varchar(20) DEFAULT 'IDLE' NOT NULL,
	"sync_started_at" timestamp,
	"last_run_at" timestamp,
	"last_run_status" varchar(20),
	"last_error_code" varchar(60),
	"last_success_at" timestamp,
	"baseline_at" timestamp,
	"auto_sync_enabled" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sentinel_connections_org_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "sentinel_control_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"rule_id" varchar(40) NOT NULL,
	"rule_version" integer NOT NULL,
	"scope_key" varchar(40) NOT NULL,
	"status" varchar(20) NOT NULL,
	"affected" integer DEFAULT 0 NOT NULL,
	"undetermined" integer DEFAULT 0 NOT NULL,
	"detail" varchar(60),
	"evaluated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_correlations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"cloud_identity_id" uuid NOT NULL,
	"local_identity_id" uuid NOT NULL,
	"status" varchar(12) NOT NULL,
	"method" varchar(30) NOT NULL,
	"confidence" integer NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"admin_decision" varchar(12),
	"decided_by" varchar(320),
	"decided_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_finding_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"finding_id" uuid NOT NULL,
	"event" varchar(20) NOT NULL,
	"at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"fingerprint" varchar(140) NOT NULL,
	"rule_id" varchar(40) NOT NULL,
	"rule_version" integer NOT NULL,
	"connection_id" uuid,
	"identity_id" uuid,
	"subject_scope" varchar(8) NOT NULL,
	"subject_label" varchar(320) NOT NULL,
	"severity" varchar(10) NOT NULL,
	"state" varchar(16) NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"duplicate_of_fingerprint" varchar(140),
	"collected_at" timestamp,
	"first_detected_at" timestamp NOT NULL,
	"last_observed_at" timestamp NOT NULL,
	"resolved_at" timestamp,
	"reopen_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sentinel_findings_org_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "sentinel_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"source" varchar(10) NOT NULL,
	"source_object_id" varchar(64) NOT NULL,
	"kind" varchar(20) NOT NULL,
	"display_name" varchar(255),
	"principal_name" varchar(320),
	"account_name" varchar(256),
	"enabled" boolean,
	"sid" varchar(184),
	"immutable_id" varchar(128),
	"synced_from_on_prem" boolean,
	"on_prem_domain" varchar(255),
	"created_at_source" timestamp,
	"last_activity_at" timestamp,
	"last_activity_source" varchar(30),
	"activity_observed_at" timestamp,
	"mfa_status" varchar(20) DEFAULT 'UNKNOWN' NOT NULL,
	"mfa_capable" boolean,
	"mfa_methods" jsonb,
	"mfa_observed_at" timestamp,
	"signals" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"service_account" varchar(12) DEFAULT 'NONE' NOT NULL,
	"first_seen_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"missing_since" timestamp,
	CONSTRAINT "sentinel_identities_org_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "sentinel_metric_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"metrics" jsonb NOT NULL,
	"taken_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_privileges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"identity_id" uuid NOT NULL,
	"privilege_type" varchar(12) NOT NULL,
	"privilege_key" varchar(80) NOT NULL,
	"name" varchar(255) NOT NULL,
	"tier" integer DEFAULT 1 NOT NULL,
	"assignment" varchar(16) NOT NULL,
	"via" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scope" varchar(255),
	"first_seen_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_reco_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"recommendation_key" varchar(60) NOT NULL,
	"from_status" varchar(16),
	"to_status" varchar(16) NOT NULL,
	"note" varchar(500),
	"actor" varchar(320) NOT NULL,
	"at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_reco_states" (
	"organization_id" uuid NOT NULL,
	"recommendation_key" varchar(60) NOT NULL,
	"status" varchar(16) DEFAULT 'OPEN' NOT NULL,
	"note" varchar(500),
	"updated_by" varchar(320),
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sentinel_reco_states_pk" PRIMARY KEY("organization_id","recommendation_key")
);
--> statement-breakpoint
CREATE TABLE "sentinel_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"inactivity_days" integer DEFAULT 90 NOT NULL,
	"stale_after_hours" integer DEFAULT 72 NOT NULL,
	"retention_days" integer DEFAULT 365 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sentinel_sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"agent_id" uuid,
	"trigger" varchar(10) NOT NULL,
	"status" varchar(20) DEFAULT 'QUEUED' NOT NULL,
	"stage" varchar(40),
	"coverage" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_code" varchar(60),
	"created_by" uuid,
	"started_at" timestamp,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sentinel_sync_runs_org_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
ALTER TABLE "sentinel_agent_chunks" ADD CONSTRAINT "sentinel_agent_chunks_run_fk" FOREIGN KEY ("organization_id","run_id") REFERENCES "public"."sentinel_sync_runs"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD CONSTRAINT "sentinel_agents_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD CONSTRAINT "sentinel_agents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_agents" ADD CONSTRAINT "sentinel_agents_conn_fk" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."sentinel_connections"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_connections" ADD CONSTRAINT "sentinel_connections_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_connections" ADD CONSTRAINT "sentinel_connections_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_control_results" ADD CONSTRAINT "sentinel_control_results_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_correlations" ADD CONSTRAINT "sentinel_correlations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_correlations" ADD CONSTRAINT "sentinel_correlations_cloud_fk" FOREIGN KEY ("organization_id","cloud_identity_id") REFERENCES "public"."sentinel_identities"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_correlations" ADD CONSTRAINT "sentinel_correlations_local_fk" FOREIGN KEY ("organization_id","local_identity_id") REFERENCES "public"."sentinel_identities"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_finding_events" ADD CONSTRAINT "sentinel_finding_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_finding_events" ADD CONSTRAINT "sentinel_finding_events_finding_fk" FOREIGN KEY ("organization_id","finding_id") REFERENCES "public"."sentinel_findings"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_findings" ADD CONSTRAINT "sentinel_findings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_findings" ADD CONSTRAINT "sentinel_findings_conn_fk" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."sentinel_connections"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_findings" ADD CONSTRAINT "sentinel_findings_identity_fk" FOREIGN KEY ("organization_id","identity_id") REFERENCES "public"."sentinel_identities"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_identities" ADD CONSTRAINT "sentinel_identities_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_identities" ADD CONSTRAINT "sentinel_identities_conn_fk" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."sentinel_connections"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_metric_snapshots" ADD CONSTRAINT "sentinel_metric_snapshots_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_privileges" ADD CONSTRAINT "sentinel_privileges_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_privileges" ADD CONSTRAINT "sentinel_privileges_conn_fk" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."sentinel_connections"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_privileges" ADD CONSTRAINT "sentinel_privileges_identity_fk" FOREIGN KEY ("organization_id","identity_id") REFERENCES "public"."sentinel_identities"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_reco_events" ADD CONSTRAINT "sentinel_reco_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_reco_states" ADD CONSTRAINT "sentinel_reco_states_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_settings" ADD CONSTRAINT "sentinel_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_sync_runs" ADD CONSTRAINT "sentinel_sync_runs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_sync_runs" ADD CONSTRAINT "sentinel_sync_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentinel_sync_runs" ADD CONSTRAINT "sentinel_sync_runs_conn_fk" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."sentinel_connections"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_agents_token_idx" ON "sentinel_agents" USING btree ("enrollment_token_hash");--> statement-breakpoint
CREATE INDEX "sentinel_agents_org_idx" ON "sentinel_agents" USING btree ("organization_id","connection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_connections_active_tenant_idx" ON "sentinel_connections" USING btree ("tenant_id") WHERE "sentinel_connections"."status" = 'ACTIVE' AND "sentinel_connections"."tenant_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "sentinel_connections_org_idx" ON "sentinel_connections" USING btree ("organization_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_control_results_idx" ON "sentinel_control_results" USING btree ("organization_id","rule_id","scope_key");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_correlations_pair_idx" ON "sentinel_correlations" USING btree ("organization_id","cloud_identity_id","local_identity_id");--> statement-breakpoint
CREATE INDEX "sentinel_correlations_status_idx" ON "sentinel_correlations" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "sentinel_finding_events_idx" ON "sentinel_finding_events" USING btree ("organization_id","finding_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_findings_fingerprint_idx" ON "sentinel_findings" USING btree ("organization_id","fingerprint");--> statement-breakpoint
CREATE INDEX "sentinel_findings_list_idx" ON "sentinel_findings" USING btree ("organization_id","state","severity");--> statement-breakpoint
CREATE INDEX "sentinel_findings_identity_idx" ON "sentinel_findings" USING btree ("organization_id","identity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_identities_source_idx" ON "sentinel_identities" USING btree ("organization_id","connection_id","source_object_id");--> statement-breakpoint
CREATE INDEX "sentinel_identities_search_idx" ON "sentinel_identities" USING btree ("organization_id","source","display_name");--> statement-breakpoint
CREATE INDEX "sentinel_identities_principal_idx" ON "sentinel_identities" USING btree ("organization_id","principal_name");--> statement-breakpoint
CREATE INDEX "sentinel_metric_snapshots_idx" ON "sentinel_metric_snapshots" USING btree ("organization_id","taken_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_privileges_unique_idx" ON "sentinel_privileges" USING btree ("organization_id","identity_id","privilege_type","privilege_key","assignment");--> statement-breakpoint
CREATE INDEX "sentinel_privileges_conn_idx" ON "sentinel_privileges" USING btree ("organization_id","connection_id");--> statement-breakpoint
CREATE INDEX "sentinel_reco_events_idx" ON "sentinel_reco_events" USING btree ("organization_id","recommendation_key","at");--> statement-breakpoint
CREATE INDEX "sentinel_sync_runs_conn_idx" ON "sentinel_sync_runs" USING btree ("organization_id","connection_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sentinel_sync_runs_live_idx" ON "sentinel_sync_runs" USING btree ("connection_id") WHERE "sentinel_sync_runs"."status" IN ('QUEUED', 'RUNNING');