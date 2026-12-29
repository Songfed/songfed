-- Keep the counters on tracks right, whatever deletes the rows (including cascades).
CREATE FUNCTION bump_track_counter() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    EXECUTE format('UPDATE tracks SET %1$I = %1$I + 1 WHERE id = $1', TG_ARGV[0]) USING NEW.track_id;
  ELSE
    EXECUTE format('UPDATE tracks SET %1$I = greatest(%1$I - 1, 0) WHERE id = $1', TG_ARGV[0]) USING OLD.track_id;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER likes_count AFTER INSERT OR DELETE ON likes FOR EACH ROW EXECUTE FUNCTION bump_track_counter('like_count');
--> statement-breakpoint
CREATE TRIGGER reposts_count AFTER INSERT OR DELETE ON reposts FOR EACH ROW EXECUTE FUNCTION bump_track_counter('repost_count');
--> statement-breakpoint
CREATE TRIGGER comments_count AFTER INSERT OR DELETE ON comments FOR EACH ROW EXECUTE FUNCTION bump_track_counter('comment_count');
