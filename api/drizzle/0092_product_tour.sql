CREATE TYPE "public"."product_tour_status" AS ENUM('IN_PROGRESS', 'COMPLETED', 'DISMISSED');--> statement-breakpoint
CREATE TABLE "user_product_tours" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"status" "product_tour_status" NOT NULL,
	"step_id" varchar(40),
	"started_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_product_tours" ADD CONSTRAINT "user_product_tours_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Accounts that exist when the tour ships already know the product: they are recorded as done (no completedAt marks them as
-- inherited) so the tour does not start by itself for them. Only accounts created from now on get it. It stays replayable.
INSERT INTO "user_product_tours" ("user_id", "status") SELECT "id", 'COMPLETED' FROM "users" ON CONFLICT ("user_id") DO NOTHING;
