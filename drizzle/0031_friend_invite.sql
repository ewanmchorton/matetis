CREATE TABLE "friend_invite" (
	"user_id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friend_invite_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "friend_invite" ADD CONSTRAINT "friend_invite_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
