ALTER TABLE "users" ADD COLUMN "first_name" varchar(120) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_name" varchar(120) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" DROP COLUMN "language";--> statement-breakpoint
ALTER TABLE "user_preferences" DROP COLUMN "timezone";--> statement-breakpoint
-- Existing accounts: the same split the profile used to apply on every read (first word / the rest), so nothing displayed
-- changes; from now on each part is stored as typed and a compound first name can be corrected once and for all.
UPDATE "users" SET "first_name" = left(split_part(s.n, ' ', 1), 120), "last_name" = left(btrim(substr(s.n, length(split_part(s.n, ' ', 1)) + 1)), 120)
FROM (SELECT "id", btrim(regexp_replace("name", '\s+', ' ', 'g')) AS n FROM "users") AS s WHERE "users"."id" = s."id";
