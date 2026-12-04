ALTER TYPE "public"."element_image_kind" ADD VALUE 'element';--> statement-breakpoint
DROP INDEX "element_image_one_main";--> statement-breakpoint
CREATE UNIQUE INDEX "element_image_one_per_screen" ON "element_image" USING btree ("element_id","kind") WHERE "element_image"."kind" <> 'practice';