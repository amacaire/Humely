ALTER TYPE "public"."program_audience_type" ADD VALUE 'SELECTION';--> statement-breakpoint
CREATE TABLE "awareness_program_audience" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"group_id" uuid,
	"employee_id" uuid,
	CONSTRAINT "awareness_program_audience_one_target_chk" CHECK (("awareness_program_audience"."group_id" is null) <> ("awareness_program_audience"."employee_id" is null))
);
--> statement-breakpoint
ALTER TABLE "awareness_program_audience" ADD CONSTRAINT "awareness_program_audience_program_id_awareness_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."awareness_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_audience" ADD CONSTRAINT "awareness_program_audience_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_audience" ADD CONSTRAINT "awareness_program_audience_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "awareness_program_audience_group_idx" ON "awareness_program_audience" USING btree ("program_id","group_id") WHERE "awareness_program_audience"."group_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "awareness_program_audience_employee_idx" ON "awareness_program_audience" USING btree ("program_id","employee_id") WHERE "awareness_program_audience"."employee_id" is not null;