ALTER TYPE "public"."notification_type" ADD VALUE 'BILLING_ATTENTION' BEFORE 'CAMPAIGN_COMPLETED';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'TRIAL_ENDING' BEFORE 'CAMPAIGN_COMPLETED';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'SEAT_LIMIT_REACHED' BEFORE 'CAMPAIGN_COMPLETED';