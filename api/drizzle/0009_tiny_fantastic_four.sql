CREATE TYPE "public"."membership_status" AS ENUM('ACTIVE', 'REMOVED');--> statement-breakpoint
CREATE TABLE "organization_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "role" NOT NULL,
	"status" "membership_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "can_create_organizations" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_members_org_user_idx" ON "organization_members" USING btree ("organization_id","user_id");
--> statement-breakpoint
-- Data backfill: every pre-existing user gets exactly one ACTIVE membership row mirroring their
-- current users.organization_id/users.role — establishing the invariant that organization_members
-- is authoritative for "which organizations can this user act in, with what role" for all
-- historical accounts too, not just ones created after this migration. users.organization_id and
-- users.role are left untouched (still used as the "home org" default at login / for display).
INSERT INTO "organization_members" ("organization_id", "user_id", "role", "status")
SELECT "organization_id", "id", "role", 'ACTIVE'
FROM "users";