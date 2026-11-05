CREATE TABLE "marketing_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(60) NOT NULL,
	"path" varchar(300),
	"referrer" varchar(300),
	"session_id" varchar(36) NOT NULL,
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketing_events_name_created_idx" ON "marketing_events" USING btree ("name","created_at");--> statement-breakpoint
CREATE INDEX "marketing_events_session_idx" ON "marketing_events" USING btree ("session_id");