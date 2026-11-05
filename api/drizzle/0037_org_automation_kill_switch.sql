ALTER TABLE "organizations" ADD COLUMN "automation_paused_at" timestamp;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "automation_paused_by" uuid;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_automation_paused_by_users_id_fk" FOREIGN KEY ("automation_paused_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;