ALTER TABLE "organizations" ADD COLUMN "stripe_subscription_schedule_id" varchar(255);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_pending_plan" varchar(20);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_pending_employees" integer;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_pending_billing" varchar(10);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_pending_effective_at" timestamp;