import type { Comment, Me, PlaylistDetail, Profile, Track } from "@app/contract";

import { publicUser } from "./data/people.ts";
import { db, findUser } from "./state.ts";

/* What the API shows of each thing to one person. `me` is null for visitors. */

export const isBlocked = (me: Profile | null, userId: string) =>
  !!me && !!db.blocks.get(me.id)?.has(userId);
export const isMuted = (me: Profile | null, userId: string) =>
  !!me && !!db.mutes.get(me.id)?.has(userId);
/** Whether a list may show the track to this person. */
export const canSee = (me: Profile | null) => (t: Track) =>
  t.user.id === me?.id ||
  (t.visibility === "public" &&
    t.state === "ready" &&
    !isBlocked(me, t.user.id) &&
    !db.blocksDomains.some((b) => b.domain === t.user.domain));

export const showTrack =
  (me: Profile | null) =>
  (t: Track): Track => {
    const u = db.users.find((x) => x.id === t.user.id)!;

    return {
      ...t,
      user: publicUser(u),
      counts: { ...t.counts, comments: db.comments.filter((c) => c.trackId === t.id).length },
      viewer: me && {
        liked: !!db.likes.get(me.id)?.has(t.id),
        reposted: !!db.reposts.get(me.id)?.has(t.id),
        isOwner: me.id === t.user.id,
      },
    };
  };
export const showProfile =
  (me: Profile | null) =>
  (u: Profile): Profile => ({
    ...u,
    counts: {
      ...u.counts,
      tracks: db.tracks.filter((t) => t.user.id === u.id && t.visibility === "public").length,
      playlists: db.playlists.filter((p) => p.user.id === u.id && p.visibility === "public").length,
    },
    viewer: me && {
      isSelf: me.id === u.id,
      follow: db.follows.get(me.id)?.get(u.id) ?? "none",
      followsYou: db.follows.get(u.id)?.get(me.id) === "following",
      blocking: isBlocked(me, u.id),
      muting: isMuted(me, u.id),
    },
  });
export const showMe = (me: Profile): Me => ({
  ...db.me.get(me.id)!,
  ...showProfile(me)(findUser(me.id)),
  unreadNotifications: (db.notifications.get(me.id) ?? []).filter((n) => !n.read).length,
  pendingFollowRequests: db.requests.get(me.id)?.length ?? 0,
});

export const showPlaylist =
  (me: Profile | null) =>
  (p: PlaylistDetail): PlaylistDetail => {
    const tracks = p.tracks
      .map((t) => db.tracks.find((x) => x.id === t.id))
      .filter((t) => !!t)
      .filter(canSee(me))
      .map(showTrack(me));

    return {
      ...p,
      tracks,
      trackCount: tracks.length,
      artworkUrl: p.artworkUrl ?? tracks.find((t) => t.artworkUrl)?.artworkUrl ?? null,
      covers: p.artworkUrl
        ? []
        : tracks.slice(0, 4).map((t) => ({ id: t.id, artworkUrl: t.artworkUrl, title: t.title })),
      likes: [...db.setLikes.values()].filter((s) => s.has(p.id)).length,
      viewer: me && { liked: !!db.setLikes.get(me.id)?.has(p.id) },
      durationMs: tracks.reduce((n, t) => n + (t.durationMs ?? 0), 0),
    };
  };
export const showComment =
  (me: Profile | null) =>
  (c: Comment): Comment => ({
    ...c,
    canDelete:
      !!me &&
      (me.id === c.user.id ||
        db.me.get(me.id)?.role !== "user" ||
        db.tracks.find((t) => t.id === c.trackId)?.user.id === me.id),
  });
export const paged = <X>(items: X[], q: { cursor?: string; limit?: number }) => {
  const from = Number(q.cursor ?? 0);
  const n = q.limit ?? 20;

  return {
    items: items.slice(from, from + n),
    nextCursor: from + n < items.length ? String(from + n) : null,
  };
};

export const newest = (a: Track, b: Track) =>
  (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt);
