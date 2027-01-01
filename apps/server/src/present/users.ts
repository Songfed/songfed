import type * as api from "@app/contract";
import { and, eq, inArray, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import type { Config } from "../config.ts";
import { blocks, follows, mutes, playlists, tracks, users } from "../db/schema/index.ts";
import { handleOf, imageUrl, userPath } from "./paths.ts";
import type { UserRow, ViewerId } from "./rows.ts";

export function toUser(config: Config, user: UserRow): api.User {
  return {
    id: user.id,
    username: user.username,
    domain: user.domain,
    handle: handleOf(user),
    displayName: user.displayName || user.username,
    avatarUrl: imageUrl(config, user.avatar),
    isLocal: user.domain === null,
    path: userPath(user),
    originalUrl: user.domain ? (user.url ?? user.apId) : null,
  };
}

function followState(follow: { accepted: boolean } | undefined): api.FollowState {
  if (!follow) {
    return "none";
  }

  return follow.accepted ? "following" : "requested";
}

export async function toProfiles(
  app: App,
  rows: UserRow[],
  viewer: ViewerId,
): Promise<api.Profile[]> {
  if (rows.length === 0) {
    return [];
  }

  const ids = rows.map((row) => row.id);
  const counts = await app.db
    .select({
      id: users.id,
      tracks: sql<number>`(select count(*)::int from ${tracks} t where t.user_id = users.id and t.visibility = 'public' and t.state = 'ready')`,
      playlists: sql<number>`(select count(*)::int from ${playlists} p where p.user_id = users.id and p.visibility = 'public')`,
      following: sql<number>`(select count(*)::int from ${follows} f where f.follower_id = users.id and f.accepted)`,
    })
    .from(users)
    .where(inArray(users.id, ids));
  const [out, back, blocked, muted] = viewer
    ? await Promise.all([
        app.db
          .select()
          .from(follows)
          .where(and(eq(follows.followerId, viewer), inArray(follows.followeeId, ids))),
        app.db
          .select()
          .from(follows)
          .where(
            and(
              eq(follows.followeeId, viewer),
              inArray(follows.followerId, ids),
              eq(follows.accepted, true),
            ),
          ),
        app.db
          .select()
          .from(blocks)
          .where(and(eq(blocks.blockerId, viewer), inArray(blocks.blockedId, ids))),
        app.db
          .select()
          .from(mutes)
          .where(and(eq(mutes.muterId, viewer), inArray(mutes.mutedId, ids))),
      ])
    : [[], [], [], []];

  return rows.map((row) => {
    const count = counts.find((other) => other.id === row.id);
    const follow = out.find((other) => other.followeeId === row.id);

    return {
      ...toUser(app.config, row),
      bio: row.bio,
      bioHtml: row.bioHtml,
      bannerUrl: imageUrl(app.config, row.banner),
      location: row.location,
      links: row.links.map(({ label, url, verifiedAt }) => ({
        label,
        url,
        verifiedAt: verifiedAt ?? null,
      })),
      requiresFollowApproval: row.requiresFollowApproval,
      createdAt: row.createdAt.toISOString(),
      counts: {
        tracks: count?.tracks ?? 0,
        playlists: count?.playlists ?? 0,
        followers: row.followerCount,
        following: count?.following ?? 0,
      },
      viewer: viewer
        ? {
            isSelf: viewer === row.id,
            follow: followState(follow),
            followsYou: back.some((other) => other.followerId === row.id),
            blocking: blocked.some((other) => other.blockedId === row.id),
            muting: muted.some((other) => other.mutedId === row.id),
          }
        : null,
    };
  });
}
