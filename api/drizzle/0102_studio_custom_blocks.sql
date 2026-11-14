CREATE TABLE "studio_custom_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"category" varchar(60) DEFAULT 'Général' NOT NULL,
	"kind" varchar(10) DEFAULT 'both' NOT NULL,
	"blocks" jsonb NOT NULL,
	"is_favorite" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studio_custom_blocks" ADD CONSTRAINT "studio_custom_blocks_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_custom_blocks" ADD CONSTRAINT "studio_custom_blocks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "studio_custom_blocks_org_idx" ON "studio_custom_blocks" USING btree ("organization_id");