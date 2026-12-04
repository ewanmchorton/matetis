ALTER TYPE "public"."library_practice_kind" ADD VALUE 'text';--> statement-breakpoint
ALTER TABLE "library_practice" ADD COLUMN "image_path" text;
