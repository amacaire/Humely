CREATE TYPE "public"."product_module" AS ENUM('SIMULATOR', 'TRAINING', 'RISK');--> statement-breakpoint
CREATE TABLE "organization_locked_modules" (
	"organization_id" uuid NOT NULL,
	"module" "product_module" NOT NULL,
	"locked_at" timestamp DEFAULT now() NOT NULL,
	"locked_by" uuid,
	CONSTRAINT "organization_locked_modules_organization_id_module_pk" PRIMARY KEY("organization_id","module")
);
--> statement-breakpoint
ALTER TABLE "organization_locked_modules" ADD CONSTRAINT "organization_locked_modules_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_locked_modules" ADD CONSTRAINT "organization_locked_modules_locked_by_users_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;