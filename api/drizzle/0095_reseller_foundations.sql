CREATE TABLE "organization_private_meta" (
	"user_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "organization_private_meta_user_id_organization_id_pk" PRIMARY KEY("user_id","organization_id")
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "status" varchar(12) DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "status_changed_at" timestamp;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "logo_version" varchar(16);--> statement-breakpoint
ALTER TABLE "organization_private_meta" ADD CONSTRAINT "organization_private_meta_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_private_meta" ADD CONSTRAINT "organization_private_meta_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_private_meta_org_idx" ON "organization_private_meta" USING btree ("organization_id");--> statement-breakpoint
-- Backfills. An organisation that was switched off before this column existed (is_active = false) is SUSPENDED; every other one stays ACTIVE.
UPDATE "organizations" SET "status" = 'SUSPENDED', "status_changed_at" = now() WHERE "is_active" = false;--> statement-breakpoint
-- The logo's version hash = the first 12 hex digits of the SHA-256 of its decoded bytes, exactly what decodeLogo() computes in the API.
UPDATE "organizations" SET "logo_version" = substr(encode(sha256(decode(split_part("logo_data_url", ',', 2), 'base64')), 'hex'), 1, 12) WHERE "logo_data_url" IS NOT NULL AND "logo_data_url" LIKE 'data:image/%;base64,%';
