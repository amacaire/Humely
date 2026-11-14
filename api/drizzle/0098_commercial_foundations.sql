CREATE TABLE "entitlement_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" varchar(8) NOT NULL,
	"key" varchar(60) NOT NULL,
	"value" jsonb,
	"source" varchar(10) DEFAULT 'ADMIN' NOT NULL,
	"reason" varchar(300) NOT NULL,
	"granted_by" varchar(255) NOT NULL,
	"starts_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp,
	"revoked_at" timestamp,
	"revoked_by" varchar(255),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_client_billing" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"partner_user_id" uuid NOT NULL,
	"plan" varchar(20) NOT NULL,
	"seat_cap" integer,
	"resale_monthly_cents" integer,
	"created_by" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_user_id" uuid NOT NULL,
	"period" varchar(7) NOT NULL,
	"offer_snapshot" jsonb NOT NULL,
	"statement" jsonb NOT NULL,
	"net_cents" integer NOT NULL,
	"created_by" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quota_usage" (
	"organization_id" uuid NOT NULL,
	"quota" varchar(30) NOT NULL,
	"period" varchar(5) NOT NULL,
	"window_start" date NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"by_feature" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "quota_usage_organization_id_quota_period_window_start_pk" PRIMARY KEY("organization_id","quota","period","window_start")
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "seat_limit" integer;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_employees" integer;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_cancel_at_period_end" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_catalog_version" varchar(40);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "past_due_since" timestamp;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "billing_mode" varchar(10) DEFAULT 'DIRECT' NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_offers" ADD COLUMN "tier_basis" varchar(14) DEFAULT 'CLIENTS' NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_offers" ADD COLUMN "wholesale_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_client_billing" ADD CONSTRAINT "partner_client_billing_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_client_billing" ADD CONSTRAINT "partner_client_billing_partner_user_id_users_id_fk" FOREIGN KEY ("partner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_statements" ADD CONSTRAINT "partner_statements_partner_user_id_users_id_fk" FOREIGN KEY ("partner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quota_usage" ADD CONSTRAINT "quota_usage_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entitlement_grants_org_idx" ON "entitlement_grants" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "partner_client_billing_partner_idx" ON "partner_client_billing" USING btree ("partner_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "partner_statements_partner_period_idx" ON "partner_statements" USING btree ("partner_user_id","period");--> statement-breakpoint
-- ── Seat limit: the database refuses to let an organisation hold more BILLABLE collaborators than its `seat_limit` ─────────────────────────
-- Billable = status ACTIVE, not archived (deleted_at IS NULL), not an erasure tombstone: the SAME predicate as commercial/seats.ts#isBillableEmployee.
-- Statement-level AFTER triggers with transition tables: one check per organisation per statement, and they see every row the statement wrote.
-- The organisation row is locked FOR NO KEY UPDATE (it does not block foreign-key checks from other tables), so two administrators adding people at the
-- same moment are serialised: the second counts after the first commits. seat_limit NULL = no cap. Raises SQLSTATE HM402 (mapped to HTTP 409 SEAT_LIMIT_EXCEEDED).
CREATE OR REPLACE FUNCTION hm_check_seat_limit(p_org uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_limit integer;
  v_count bigint;
BEGIN
  SELECT seat_limit INTO v_limit FROM organizations WHERE id = p_org FOR NO KEY UPDATE;
  IF v_limit IS NULL THEN RETURN; END IF;
  SELECT count(*) INTO v_count FROM employees
    WHERE organization_id = p_org AND status = 'ACTIVE' AND deleted_at IS NULL AND email NOT LIKE '%@deleted.invalid';
  IF v_count > v_limit THEN
    RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE = 'HM402', DETAIL = format('limit=%s;billable=%s', v_limit, v_count);
  END IF;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION hm_seat_limit_after_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_org uuid;
BEGIN
  FOR v_org IN
    SELECT DISTINCT n.organization_id FROM new_rows n
    WHERE n.status = 'ACTIVE' AND n.deleted_at IS NULL AND n.email NOT LIKE '%@deleted.invalid'
    ORDER BY n.organization_id
  LOOP
    PERFORM hm_check_seat_limit(v_org);
  END LOOP;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION hm_seat_limit_after_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_org uuid;
BEGIN
  FOR v_org IN
    SELECT DISTINCT n.organization_id FROM new_rows n JOIN old_rows o ON o.id = n.id
    WHERE (n.status = 'ACTIVE' AND n.deleted_at IS NULL AND n.email NOT LIKE '%@deleted.invalid')
      AND NOT (o.status = 'ACTIVE' AND o.deleted_at IS NULL AND o.email NOT LIKE '%@deleted.invalid')
    ORDER BY n.organization_id
  LOOP
    PERFORM hm_check_seat_limit(v_org);
  END LOOP;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER employees_seat_limit_insert AFTER INSERT ON employees REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION hm_seat_limit_after_insert();
--> statement-breakpoint
CREATE TRIGGER employees_seat_limit_update AFTER UPDATE ON employees REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION hm_seat_limit_after_update();
