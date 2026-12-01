ALTER TABLE "push_subscription" ADD COLUMN "audience" text DEFAULT 'person' NOT NULL;--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_audience" CHECK ("push_subscription"."audience" in ('person', 'admin'));--> statement-breakpoint
-- Уже сохранённые подписки администратора относятся к приложению «МАТЭТИС Админ».
UPDATE "push_subscription" AS subscription
SET "audience" = 'admin'
FROM "user"
WHERE "user"."id" = subscription."user_id" AND "user"."role" = 'admin';--> statement-breakpoint
ALTER TABLE "person_settings" ADD COLUMN "morning_reminder" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "person_settings" ADD COLUMN "evening_reminder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE TABLE "practice_reminder_delivery" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"part" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "practice_reminder_delivery_user_id_day_part_pk" PRIMARY KEY("user_id","day","part"),
	CONSTRAINT "practice_reminder_delivery_part" CHECK ("practice_reminder_delivery"."part" in ('morning', 'evening'))
);--> statement-breakpoint
ALTER TABLE "practice_reminder_delivery" ADD CONSTRAINT "practice_reminder_delivery_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
