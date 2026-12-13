CREATE TABLE "push_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"subscription_id" uuid NOT NULL,
	"topic" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"provider_result" text,
	"provider_at" timestamp with time zone,
	"received_at" timestamp with time zone,
	"display_at" timestamp with time zone,
	"display_accepted" boolean,
	"listed" boolean,
	CONSTRAINT "push_attempt_topic" CHECK ("push_attempt"."topic" in ('morning', 'evening', 'phrase')),
	CONSTRAINT "push_attempt_result" CHECK ("push_attempt"."provider_result" in ('sent', 'gone', 'skipped', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "push_attempt" ADD CONSTRAINT "push_attempt_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_attempt_created_idx" ON "push_attempt" USING btree ("created_at");