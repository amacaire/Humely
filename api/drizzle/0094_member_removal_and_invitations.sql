CREATE TABLE "organization_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" varchar(255) NOT NULL,
	"role" "role" NOT NULL,
	"custom_role_id" uuid,
	"permission_grants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"permission_revokes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"scoped_group_ids" jsonb,
	"token_hash" text NOT NULL,
	"invited_by" uuid,
	"invited_by_name" varchar(255) DEFAULT '' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"last_sent_at" timestamp DEFAULT now() NOT NULL,
	"send_count" integer DEFAULT 1 NOT NULL,
	"accepted_at" timestamp,
	"accepted_by" uuid,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "organization_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "organization_members" ADD COLUMN "removed_at" timestamp;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_custom_role_id_custom_roles_id_fk" FOREIGN KEY ("custom_role_id") REFERENCES "public"."custom_roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_invitations_org_idx" ON "organization_invitations" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invitations_live_idx" ON "organization_invitations" USING btree ("organization_id",lower("email")) WHERE "organization_invitations"."accepted_at" is null and "organization_invitations"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "organization_members_user_idx" ON "organization_members" USING btree ("user_id","status");--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "industry";--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "company_size";--> statement-breakpoint
-- Leaving an organisation is now per membership (UsersService.remove), no longer a global switch on the shared account: every account
-- that was deactivated (the old behaviour: users.is_active = false, which hit ALL of its organisations) keeps its history but loses
-- its memberships, and the account itself is usable again — it can be invited back, here or elsewhere.
UPDATE "organization_members" AS m SET "status" = 'REMOVED', "removed_at" = now() FROM "users" AS u WHERE u."id" = m."user_id" AND u."is_active" = false AND m."status" = 'ACTIVE';--> statement-breakpoint
UPDATE "users" SET "is_active" = true WHERE "is_active" = false;
