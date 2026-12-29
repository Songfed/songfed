-- Finds text anywhere in a name or title through an index. Comes with PostgreSQL.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "follower_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "reports_target" ON "reports" USING btree ("target_user_id");--> statement-breakpoint
CREATE INDEX "reports_track" ON "reports" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "reports_comment" ON "reports" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "email_tokens_user" ON "email_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "users_handle" ON "users" USING btree (lower("username"),"domain");--> statement-breakpoint
CREATE INDEX "users_popular" ON "users" USING btree ("follower_count" DESC NULLS FIRST,"created_at");--> statement-breakpoint
CREATE INDEX "users_find" ON "users" USING gin ("display_name" gin_trgm_ops,("username" || coalesce('@' || "domain", '')) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "playlists_find" ON "playlists" USING gin ("title" gin_trgm_ops,"description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "comments_user" ON "comments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_actor" ON "notifications" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "notifications_track" ON "notifications" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "notifications_comment" ON "notifications" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "history_track" ON "history" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "tracks_genre" ON "tracks" USING btree (lower("genre"),"published_at","id") WHERE "tracks"."visibility" = 'public' and "tracks"."state" = 'ready';--> statement-breakpoint
CREATE INDEX "tracks_title" ON "tracks" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
-- Counting followers each time gets slow for popular people, so a trigger keeps the number.
CREATE FUNCTION bump_follower_count() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  person uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.followee_id ELSE NEW.followee_id END;
  change integer := CASE WHEN TG_OP <> 'DELETE' AND NEW.accepted THEN 1 ELSE 0 END
                  - CASE WHEN TG_OP <> 'INSERT' AND OLD.accepted THEN 1 ELSE 0 END;
BEGIN
  IF change <> 0 THEN
    UPDATE users SET follower_count = greatest(follower_count + change, 0) WHERE id = person;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
-- No follow may come in between the count and the trigger.
LOCK TABLE follows IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
UPDATE users SET follower_count = f.n
FROM (SELECT followee_id, count(*) AS n FROM follows WHERE accepted GROUP BY followee_id) f
WHERE f.followee_id = users.id;--> statement-breakpoint
CREATE TRIGGER follows_count AFTER INSERT OR DELETE OR UPDATE OF accepted ON follows FOR EACH ROW EXECUTE FUNCTION bump_follower_count();
