CREATE TYPE "public"."program_kind" AS ENUM('SIMULATION', 'TRAINING');--> statement-breakpoint
CREATE TYPE "public"."program_selection_strategy" AS ENUM('FIXED', 'ROTATION', 'RANDOM');--> statement-breakpoint
CREATE TABLE "awareness_program_trainings" (
	"program_id" uuid NOT NULL,
	"training_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "awareness_program_trainings_program_id_training_id_pk" PRIMARY KEY("program_id","training_id")
);
--> statement-breakpoint
DROP INDEX "training_assignments_course_person_idx";--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "kind" "program_kind" DEFAULT 'SIMULATION' NOT NULL;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "selection_strategy" "program_selection_strategy" DEFAULT 'FIXED' NOT NULL;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "cooldown_days" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "awareness_programs" ADD COLUMN "weekly_cap" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "program_id" uuid;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD COLUMN "cycle_key" varchar(120);--> statement-breakpoint
ALTER TABLE "awareness_program_trainings" ADD CONSTRAINT "awareness_program_trainings_program_id_awareness_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."awareness_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awareness_program_trainings" ADD CONSTRAINT "awareness_program_trainings_training_id_training_modules_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."training_modules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "awareness_program_trainings_position_idx" ON "awareness_program_trainings" USING btree ("program_id","position");--> statement-breakpoint
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_program_id_awareness_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."awareness_programs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "training_assignments_program_cycle_idx" ON "training_assignments" USING btree ("program_id","employee_id","cycle_key") WHERE "training_assignments"."program_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "training_assignments_course_person_idx" ON "training_assignments" USING btree ("training_id","employee_id") WHERE "training_assignments"."version_id" is not null and "training_assignments"."program_id" is null;