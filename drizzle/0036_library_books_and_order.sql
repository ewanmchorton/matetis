CREATE TABLE "library_book" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"format" text NOT NULL,
	"file_name" text NOT NULL,
	"cover_path" text,
	CONSTRAINT "library_book_file_name_unique" UNIQUE("file_name"),
	CONSTRAINT "library_book_format" CHECK ("library_book"."format" in ('pdf', 'djvu', 'epub', 'fb2'))
);
--> statement-breakpoint
ALTER TABLE "program_video" ADD COLUMN "library_position" smallint;