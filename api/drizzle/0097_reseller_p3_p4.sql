CREATE TABLE "client_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"created_by" uuid,
	"token_hash" varchar(64) NOT NULL,
	"label" varchar(120) DEFAULT '' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp,
	"last_viewed_at" timestamp,
	"view_count" integer DEFAULT 0 NOT NULL,
	"include_benchmark" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "client_shares_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "distribution_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_user_id" uuid NOT NULL,
	"reseller_user_id" uuid,
	"reseller_email" varchar(255) NOT NULL,
	"status" varchar(10) DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp,
	"ended_at" timestamp,
	"ended_by" varchar(12)
);
--> statement-breakpoint
CREATE TABLE "partner_api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"key_prefix" varchar(16) NOT NULL,
	"key_hash" varchar(64) NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"expires_at" timestamp,
	"last_used_at" timestamp,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "partner_api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "partner_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"status" varchar(12) DEFAULT 'DRAFT' NOT NULL,
	"currency" varchar(3) DEFAULT 'EUR' NOT NULL,
	"tiers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"terms" text DEFAULT '' NOT NULL,
	"terms_version" integer DEFAULT 1 NOT NULL,
	"self_service_enabled" boolean DEFAULT false NOT NULL,
	"created_by" varchar(255),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"published_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "partner_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key_id" uuid NOT NULL,
	"idempotency_key" varchar(120) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"status" integer NOT NULL,
	"response" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_webhook_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"webhook_id" uuid NOT NULL,
	"event" varchar(60) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" varchar(12) DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp DEFAULT now() NOT NULL,
	"response_status" integer,
	"last_error" varchar(300),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"delivered_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "partner_webhooks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"url" text NOT NULL,
	"secret_encrypted" text NOT NULL,
	"events" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"disabled_reason" varchar(120),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_alert_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"severity" varchar(10) DEFAULT 'warning' NOT NULL,
	"message" varchar(300) NOT NULL,
	"first_seen_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"notified_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "portfolio_alert_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"threshold" integer,
	"tag" varchar(30),
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reseller_brand_defaults" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"brand_organization_id" uuid,
	"apply_to_new_clients" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "brand_organization_id" uuid;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "brand_sender_name" varchar(120);--> statement-breakpoint
ALTER TABLE "portfolio_digest_preferences" ADD COLUMN "daily_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolio_digest_preferences" ADD COLUMN "last_daily_date" varchar(10);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "can_distribute" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "reseller_terms_version" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "reseller_activated_at" timestamp;--> statement-breakpoint
ALTER TABLE "client_shares" ADD CONSTRAINT "client_shares_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_shares" ADD CONSTRAINT "client_shares_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_links" ADD CONSTRAINT "distribution_links_distributor_user_id_users_id_fk" FOREIGN KEY ("distributor_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_links" ADD CONSTRAINT "distribution_links_reseller_user_id_users_id_fk" FOREIGN KEY ("reseller_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_api_keys" ADD CONSTRAINT "partner_api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_requests" ADD CONSTRAINT "partner_requests_key_id_partner_api_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."partner_api_keys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_webhook_deliveries" ADD CONSTRAINT "partner_webhook_deliveries_webhook_id_partner_webhooks_id_fk" FOREIGN KEY ("webhook_id") REFERENCES "public"."partner_webhooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_webhooks" ADD CONSTRAINT "partner_webhooks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_alert_events" ADD CONSTRAINT "portfolio_alert_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_alert_events" ADD CONSTRAINT "portfolio_alert_events_rule_id_portfolio_alert_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."portfolio_alert_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_alert_events" ADD CONSTRAINT "portfolio_alert_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_alert_rules" ADD CONSTRAINT "portfolio_alert_rules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_brand_defaults" ADD CONSTRAINT "reseller_brand_defaults_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_brand_defaults" ADD CONSTRAINT "reseller_brand_defaults_brand_organization_id_organizations_id_fk" FOREIGN KEY ("brand_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_shares_org_idx" ON "client_shares" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "distribution_links_distributor_idx" ON "distribution_links" USING btree ("distributor_user_id");--> statement-breakpoint
CREATE INDEX "distribution_links_reseller_idx" ON "distribution_links" USING btree ("reseller_user_id");--> statement-breakpoint
CREATE INDEX "partner_api_keys_user_idx" ON "partner_api_keys" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "partner_offers_one_published_idx" ON "partner_offers" USING btree ("status") WHERE "partner_offers"."status" = 'PUBLISHED';--> statement-breakpoint
CREATE UNIQUE INDEX "partner_requests_key_idem_idx" ON "partner_requests" USING btree ("key_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "partner_deliveries_due_idx" ON "partner_webhook_deliveries" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "partner_deliveries_webhook_idx" ON "partner_webhook_deliveries" USING btree ("webhook_id","created_at");--> statement-breakpoint
CREATE INDEX "partner_webhooks_user_idx" ON "partner_webhooks" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "portfolio_alert_events_rule_org_idx" ON "portfolio_alert_events" USING btree ("rule_id","organization_id");--> statement-breakpoint
CREATE INDEX "portfolio_alert_events_user_idx" ON "portfolio_alert_events" USING btree ("user_id","resolved_at");--> statement-breakpoint
CREATE INDEX "portfolio_alert_rules_user_idx" ON "portfolio_alert_rules" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_brand_organization_id_organizations_id_fk" FOREIGN KEY ("brand_organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;