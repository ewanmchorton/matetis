CREATE TABLE "practice_reminder_text" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"part" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_reminder_text_unique" UNIQUE("part","text"),
	CONSTRAINT "practice_reminder_text_part" CHECK ("practice_reminder_text"."part" in ('morning', 'evening'))
);
--> statement-breakpoint
ALTER TABLE "practice_reminder_delivery" ADD COLUMN "text_id" uuid;--> statement-breakpoint
ALTER TABLE "practice_reminder_delivery" ADD COLUMN "round" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "practice_reminder_delivery" ADD CONSTRAINT "practice_reminder_delivery_text_id_practice_reminder_text_id_fk" FOREIGN KEY ("text_id") REFERENCES "public"."practice_reminder_text"("id") ON DELETE set null ON UPDATE no action;