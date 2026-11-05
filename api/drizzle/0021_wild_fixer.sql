CREATE TABLE "campaign_password_strength" (
	"campaign_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"level" varchar(12) NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "campaign_password_strength_campaign_id_level_pk" PRIMARY KEY("campaign_id","level")
);
--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD COLUMN "strength_recorded_at" timestamp;--> statement-breakpoint
ALTER TABLE "campaign_password_strength" ADD CONSTRAINT "campaign_password_strength_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_password_strength" ADD CONSTRAINT "campaign_password_strength_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;