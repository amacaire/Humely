CREATE TABLE "awareness_program_exclusions" (
	"program_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	CONSTRAINT "awareness_program_exclusions_program_id_group_id_pk" PRIMARY KEY("program_id","group_id")
);
--> statement-breakpoint
ALTER TABLE "awareness_program_exclusions" ADD CONSTRAINT "awareness_program_exclusions_program_id_awareness_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."awareness_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_exclusions" ADD CONSTRAINT "awareness_program_exclusions_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;