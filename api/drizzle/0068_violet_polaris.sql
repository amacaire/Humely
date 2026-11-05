ALTER TABLE "organization_members" ADD COLUMN "permission_grants" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_members" ADD COLUMN "permission_revokes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Preserve current behavior for every existing membership before dropping the old global columns:
-- each membership gets a copy of the account's previous global grants/revokes, which is exactly
-- what was already in effect for that membership before this migration (docs/audits/permissions-audit.md
-- §J action #13). Organizations may diverge from each other from this point on, never before it.
UPDATE "organization_members" AS "om"
SET "permission_grants" = "u"."permission_grants",
    "permission_revokes" = "u"."permission_revokes"
FROM "users" AS "u"
WHERE "u"."id" = "om"."user_id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "permission_grants";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "permission_revokes";