CREATE TABLE "stripe_webhook_events" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"type" varchar(100) NOT NULL,
	"subscription_id" varchar(255),
	"stripe_created_at" timestamp NOT NULL,
	"processed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "stripe_webhook_events_subscription_idx" ON "stripe_webhook_events" USING btree ("subscription_id","stripe_created_at");