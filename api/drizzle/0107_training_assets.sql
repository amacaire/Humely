CREATE TABLE "training_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"training_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"original_name" varchar(255) NOT NULL,
	"mime" varchar(100) NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "training_assets" ADD CONSTRAINT "training_assets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_assets" ADD CONSTRAINT "training_assets_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "training_assets_training_idx" ON "training_assets" USING btree ("training_id");--> statement-breakpoint
CREATE INDEX "training_assets_org_idx" ON "training_assets" USING btree ("organization_id");