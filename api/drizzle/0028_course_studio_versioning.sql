ALTER TYPE "public"."training_version_state" ADD VALUE 'ARCHIVED';--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "published_version_id" uuid;--> statement-breakpoint
ALTER TABLE "training_modules" ADD COLUMN "draft_version_id" uuid;--> statement-breakpoint
ALTER TABLE "training_versions" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "training_versions" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "training_modules" ADD CONSTRAINT "training_modules_published_version_id_training_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."training_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_modules" ADD CONSTRAINT "training_modules_draft_version_id_training_versions_id_fk" FOREIGN KEY ("draft_version_id") REFERENCES "public"."training_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "training_versions_one_draft_idx" ON "training_versions" USING btree ("training_id") WHERE "training_versions"."state" = 'DRAFT';