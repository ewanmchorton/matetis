CREATE TABLE "person_reach" (
	"contact" text PRIMARY KEY NOT NULL,
	"telegram_username" text,
	"phone" text,
	"preferred" text DEFAULT 'telegram' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "person_reach_contact_format" CHECK ("person_reach"."contact" ~ '^(@[a-z0-9_]{5,32}|tg:[0-9]+|[^@\s]+@[^@\s]+\.[^@\s]+)$'),
	CONSTRAINT "person_reach_preferred" CHECK ("person_reach"."preferred" in ('telegram', 'viber')),
	CONSTRAINT "person_reach_phone" CHECK ("person_reach"."phone" is null or "person_reach"."phone" ~ '^\+[0-9]{7,15}$'),
	CONSTRAINT "person_reach_telegram" CHECK ("person_reach"."telegram_username" is null or "person_reach"."telegram_username" ~ '^[a-z0-9_]{5,32}$')
);
