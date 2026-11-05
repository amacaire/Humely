CREATE TABLE "portfolio_digest_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"last_sent_period" varchar(7),
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_library_copies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source_organization_id" uuid NOT NULL,
	"target_organization_id" uuid NOT NULL,
	"item_type" varchar(20) NOT NULL,
	"source_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization_members" ADD COLUMN "last_accessed_at" timestamp;--> statement-breakpoint
ALTER TABLE "organization_private_meta" ADD COLUMN "commercial_status" varchar(16);--> statement-breakpoint
ALTER TABLE "organization_private_meta" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolio_digest_preferences" ADD CONSTRAINT "portfolio_digest_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_library_copies" ADD CONSTRAINT "portfolio_library_copies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_library_copies" ADD CONSTRAINT "portfolio_library_copies_source_organization_id_organizations_id_fk" FOREIGN KEY ("source_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_library_copies" ADD CONSTRAINT "portfolio_library_copies_target_organization_id_organizations_id_fk" FOREIGN KEY ("target_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "portfolio_library_copies_unique_idx" ON "portfolio_library_copies" USING btree ("source_organization_id","item_type","source_id","target_organization_id");--> statement-breakpoint
CREATE INDEX "portfolio_library_copies_target_idx" ON "portfolio_library_copies" USING btree ("target_organization_id");