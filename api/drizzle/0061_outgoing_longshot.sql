ALTER TABLE "organizations" ADD COLUMN "stripe_customer_id" varchar(255);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "stripe_subscription_id" varchar(255);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_status" varchar(30);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_plan" varchar(20);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_billing" varchar(10);--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "subscription_current_period_end" timestamp;