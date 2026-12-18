CREATE TABLE "companion_text" (
	"element" text NOT NULL,
	"stage" smallint NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	CONSTRAINT "companion_text_element_stage_pk" PRIMARY KEY("element","stage"),
	CONSTRAINT "companion_text_element" CHECK ("companion_text"."element" in ('wood', 'fire', 'earth', 'metal', 'water')),
	CONSTRAINT "companion_text_stage" CHECK ("companion_text"."stage" between 1 and 6)
);
