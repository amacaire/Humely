CREATE TABLE "league_recap_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"season_key" varchar(7) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"status" varchar(10) DEFAULT 'QUEUED' NOT NULL,
	"track_opens" boolean DEFAULT false NOT NULL,
	"error" varchar(300),
	"sent_at" timestamp,
	"opened_at" timestamp,
	"clicked_at" timestamp,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "league_team_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"season_key" varchar(7) NOT NULL,
	"metric" varchar(24) NOT NULL,
	"target" integer NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "league_recap_opt_out" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "league_compliance" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "real_phishing_reports" ADD COLUMN "verdict" varchar(20) DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "real_phishing_reports" ADD COLUMN "qualified_at" timestamp;--> statement-breakpoint
ALTER TABLE "real_phishing_reports" ADD COLUMN "qualified_by" uuid;--> statement-breakpoint
ALTER TABLE "league_recap_emails" ADD CONSTRAINT "league_recap_emails_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_recap_emails" ADD CONSTRAINT "league_recap_emails_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_recap_emails" ADD CONSTRAINT "league_recap_emails_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_challenges" ADD CONSTRAINT "league_team_challenges_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_challenges" ADD CONSTRAINT "league_team_challenges_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_team_challenges" ADD CONSTRAINT "league_team_challenges_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "league_recap_emails_person_season_idx" ON "league_recap_emails" USING btree ("organization_id","employee_id","season_key");--> statement-breakpoint
CREATE UNIQUE INDEX "league_recap_emails_token_idx" ON "league_recap_emails" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "league_recap_emails_org_season_idx" ON "league_recap_emails" USING btree ("organization_id","season_key");--> statement-breakpoint
CREATE UNIQUE INDEX "league_team_challenges_unique_idx" ON "league_team_challenges" USING btree ("organization_id","group_id","season_key","metric");--> statement-breakpoint
CREATE INDEX "league_team_challenges_org_season_idx" ON "league_team_challenges" USING btree ("organization_id","season_key");--> statement-breakpoint
ALTER TABLE "real_phishing_reports" ADD CONSTRAINT "real_phishing_reports_qualified_by_users_id_fk" FOREIGN KEY ("qualified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;