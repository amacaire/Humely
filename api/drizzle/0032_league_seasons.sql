CREATE TABLE "league_season_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"rank" integer NOT NULL,
	"score" integer NOT NULL,
	"previous_score" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "league_seasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"season_key" varchar(7) NOT NULL,
	"participants" integer DEFAULT 0 NOT NULL,
	"title_awarded" boolean DEFAULT false NOT NULL,
	"scoring_version" varchar(20) NOT NULL,
	"finalized_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "league_season_results" ADD CONSTRAINT "league_season_results_season_id_league_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."league_seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_season_results" ADD CONSTRAINT "league_season_results_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_season_results" ADD CONSTRAINT "league_season_results_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "league_seasons" ADD CONSTRAINT "league_seasons_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "league_season_results_slot_idx" ON "league_season_results" USING btree ("season_id","kind","rank");--> statement-breakpoint
CREATE INDEX "league_season_results_employee_idx" ON "league_season_results" USING btree ("organization_id","employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "league_seasons_org_key_idx" ON "league_seasons" USING btree ("organization_id","season_key");