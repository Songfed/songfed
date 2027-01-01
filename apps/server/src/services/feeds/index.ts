import { and, asc, desc, eq, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { playlists, playlistTracks, tracks, users } from "../../db/schema/index.ts";
import { notFound } from "../../lib/errors.ts";
import { imageUrl, listedTrack, trackWithUser, userPath } from "../../present/index.ts";
import { ownerJoin } from "../tracks/find.ts";
import { findUser } from "../users/find.ts";
import { toItems } from "./items.ts";
import { toRss } from "./rss.ts";

/** The newest tracks of an artist's feed. Feed readers keep the older ones. */
const MAX_ITEMS = 100;

// Feeds are read without an account, so they hold only what everyone may see in lists.
const listed = listedTrack(null);

/** People from other servers have their feed there, if their server makes one. */
async function findLocalUser(app: App, ref: string) {
  const user = await findUser(app, ref);

  if (user.domain !== null) {
    throw notFound("feed");
  }

  return user;
}

export async function getUserFeed(app: App, ref: string) {
  const user = await findLocalUser(app, ref);
  const rows = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(and(eq(tracks.userId, user.id), listed))
    .orderBy(desc(sql`coalesce(${tracks.publishedAt}, ${tracks.createdAt})`), desc(tracks.id))
    .limit(MAX_ITEMS);
  const name = user.displayName || user.username;
  const link = app.config.origin + userPath(user);

  return toRss(
    {
      title: name,
      author: name,
      description: user.bio,
      link,
      self: `${link}/feed.xml`,
      image: imageUrl(app.config, user.avatar),
      type: "episodic",
    },
    await toItems(app, rows),
  );
}

export async function getPlaylistFeed(app: App, ref: string, slug: string) {
  const user = await findLocalUser(app, ref);
  const [playlist] = await app.db
    .select()
    .from(playlists)
    .where(
      and(
        eq(playlists.userId, user.id),
        eq(playlists.slug, slug.toLowerCase()),
        eq(playlists.visibility, "public"),
      ),
    );

  if (!playlist) {
    throw notFound("feed");
  }

  const rows = await app.db
    .select(trackWithUser)
    .from(playlistTracks)
    .innerJoin(tracks, eq(tracks.id, playlistTracks.trackId))
    .innerJoin(users, ownerJoin)
    .where(and(eq(playlistTracks.playlistId, playlist.id), listed))
    .orderBy(asc(playlistTracks.position));
  const link = `${app.config.origin}${userPath(user)}/sets/${encodeURIComponent(playlist.slug)}`;
  const artwork = playlist.artwork ?? rows.find(({ track }) => track.artwork)?.track.artwork;

  return toRss(
    {
      title: playlist.title,
      author: user.displayName || user.username,
      description: playlist.description,
      link,
      self: `${link}/feed.xml`,
      image: imageUrl(app.config, artwork ?? null),
      type: "serial",
    },
    await toItems(app, rows),
  );
}
