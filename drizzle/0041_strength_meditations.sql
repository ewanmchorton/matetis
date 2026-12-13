CREATE TABLE "strength_excerpt" (
	"meditation_id" uuid NOT NULL,
	"week" smallint NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "strength_excerpt_meditation_id_week_pk" PRIMARY KEY("meditation_id","week"),
	CONSTRAINT "strength_excerpt_week" CHECK ("strength_excerpt"."week" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "strength_meditation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"practice_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"weeks" smallint NOT NULL,
	CONSTRAINT "strength_meditation_position" UNIQUE("practice_id","position"),
	CONSTRAINT "strength_meditation_weeks" CHECK ("strength_meditation"."weeks" between 2 and 4)
);
--> statement-breakpoint
CREATE TABLE "strength_plan" (
	"practice_id" uuid PRIMARY KEY NOT NULL,
	"instructions" text NOT NULL,
	"revision" uuid DEFAULT gen_random_uuid() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "strength_quality" (
	"meditation_id" uuid NOT NULL,
	"type_id" text NOT NULL,
	"quality" text NOT NULL,
	CONSTRAINT "strength_quality_meditation_id_type_id_pk" PRIMARY KEY("meditation_id","type_id")
);
--> statement-breakpoint
ALTER TABLE "strength_excerpt" ADD CONSTRAINT "strength_excerpt_meditation_id_strength_meditation_id_fk" FOREIGN KEY ("meditation_id") REFERENCES "public"."strength_meditation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strength_meditation" ADD CONSTRAINT "strength_meditation_practice_id_strength_plan_practice_id_fk" FOREIGN KEY ("practice_id") REFERENCES "public"."strength_plan"("practice_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strength_plan" ADD CONSTRAINT "strength_plan_practice_id_practice_id_fk" FOREIGN KEY ("practice_id") REFERENCES "public"."practice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strength_quality" ADD CONSTRAINT "strength_quality_meditation_id_strength_meditation_id_fk" FOREIGN KEY ("meditation_id") REFERENCES "public"."strength_meditation"("id") ON DELETE cascade ON UPDATE no action;