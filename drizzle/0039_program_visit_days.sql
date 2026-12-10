CREATE TABLE "program_visit" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	CONSTRAINT "program_visit_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "program_start" ADD COLUMN "tracking_from" date;--> statement-breakpoint
ALTER TABLE "program_visit" ADD CONSTRAINT "program_visit_user_id_program_start_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."program_start"("user_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
UPDATE program_start s SET tracking_from = greatest(s.started_on,
  (CURRENT_TIMESTAMP AT TIME ZONE coalesce(
    (SELECT time_zone FROM person_settings WHERE user_id = s.user_id), 'Europe/Minsk'
  ))::date);
