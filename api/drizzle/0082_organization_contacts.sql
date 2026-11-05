ALTER TABLE "organizations" ADD COLUMN "contacts" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
-- The security contact used to live only in the post-click page settings: it becomes the organisation's own (Paramètres →
-- Général → Contacts), so every surface reads one value. Copied, not moved: the old key stays readable by older code.
UPDATE "organizations" SET "contacts" = jsonb_build_object('securityContact', left(btrim("learning_settings"->>'securityTeamContact'), 200))
WHERE coalesce(btrim("learning_settings"->>'securityTeamContact'), '') <> '' AND "contacts" = '{}'::jsonb;
