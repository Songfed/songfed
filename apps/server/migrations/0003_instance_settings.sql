CREATE TABLE "instance_settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"name" text,
	"description" text,
	"contact_email" text,
	"language" text,
	"registration_open" boolean,
	"logo" text,
	CONSTRAINT "instance_settings_one_row" CHECK ("instance_settings"."id")
);
