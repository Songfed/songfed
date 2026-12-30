CREATE TABLE "track_days" (
	"track_id" uuid NOT NULL,
	"day" date NOT NULL,
	"plays" integer NOT NULL,
	CONSTRAINT "track_days_track_id_day_pk" PRIMARY KEY("track_id","day")
);
--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "daily_plays_since" date DEFAULT (now() at time zone 'utc')::date NOT NULL;--> statement-breakpoint
ALTER TABLE "track_days" ADD CONSTRAINT "track_days_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- The row keeps the day this ran, so that days before it are not taken for days without plays.
INSERT INTO "instance_settings" ("id") VALUES (true) ON CONFLICT DO NOTHING;
