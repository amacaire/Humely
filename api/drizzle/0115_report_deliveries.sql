CREATE TYPE "public"."report_delivery_status" AS ENUM('PENDING', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."report_delivery_trigger" AS ENUM('SCHEDULED', 'RETRY', 'MANUAL');--> statement-breakpoint
CREATE TABLE "report_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"recipient" varchar(255) NOT NULL,
	"status" "report_delivery_status" DEFAULT 'PENDING' NOT NULL,
	"trigger" "report_delivery_trigger" NOT NULL,
	"error" varchar(300),
	"attempted_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "report_deliveries" ADD CONSTRAINT "report_deliveries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_deliveries" ADD CONSTRAINT "report_deliveries_snapshot_id_report_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."report_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_deliveries_snapshot_idx" ON "report_deliveries" USING btree ("snapshot_id","attempted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "report_deliveries_live_idx" ON "report_deliveries" USING btree ("snapshot_id",lower("recipient")) WHERE "report_deliveries"."status" in ('PENDING', 'SENT');