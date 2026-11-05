CREATE TYPE "public"."report_source" AS ENUM('OUTLOOK', 'GMAIL', 'OTHER');--> statement-breakpoint
CREATE TABLE "real_phishing_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"employee_id" uuid,
	"reporter_email" varchar(255) NOT NULL,
	"subject" varchar(500),
	"sender_email" varchar(255),
	"message_id" varchar(500),
	"source" "report_source" DEFAULT 'OTHER' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "real_phishing_reports" ADD CONSTRAINT "real_phishing_reports_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "real_phishing_reports" ADD CONSTRAINT "real_phishing_reports_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;