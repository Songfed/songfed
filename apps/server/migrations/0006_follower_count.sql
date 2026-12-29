-- Once for each statement instead of once for each row. Someone with many followers can
-- leave, and changing one row that many times in one transaction gets slower each time.
DROP TRIGGER follows_count ON follows;--> statement-breakpoint
DROP FUNCTION bump_follower_count();--> statement-breakpoint
CREATE FUNCTION count_followers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE users SET follower_count = follower_count + c.n
    FROM (SELECT followee_id, count(*) AS n FROM added WHERE accepted GROUP BY 1) c
    WHERE users.id = c.followee_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE users SET follower_count = greatest(follower_count - c.n, 0)
    FROM (SELECT followee_id, count(*) AS n FROM removed WHERE accepted GROUP BY 1) c
    WHERE users.id = c.followee_id;
  ELSE
    UPDATE users SET follower_count = greatest(follower_count + c.n, 0)
    FROM (
      SELECT followee_id, sum(n) AS n FROM (
        SELECT followee_id, 1 AS n FROM added WHERE accepted
        UNION ALL SELECT followee_id, -1 FROM removed WHERE accepted
      ) changes GROUP BY 1 HAVING sum(n) <> 0
    ) c
    WHERE users.id = c.followee_id;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER follows_added AFTER INSERT ON follows REFERENCING NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION count_followers();--> statement-breakpoint
CREATE TRIGGER follows_removed AFTER DELETE ON follows REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION count_followers();--> statement-breakpoint
CREATE TRIGGER follows_changed AFTER UPDATE ON follows REFERENCING OLD TABLE AS removed NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION count_followers();
