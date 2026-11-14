ALTER TABLE "training_attempts" ADD COLUMN "last_item_id" varchar(80);--> statement-breakpoint
ALTER TABLE "training_attempts" ADD COLUMN "last_seen_at" timestamp;