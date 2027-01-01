import type { Track } from "@app/contract";

import type { Context, Handlers } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { iso } from "../data/shared.ts";
import { Fail, missing } from "../errors.ts";
import { db, findUser } from "../state.ts";
import { canSee, isMuted, newest, paged, showPlaylist, showProfile, showTrack } from "../views.ts";

const publicTracks = (c: Context) => {
  const q = c.query as { tag?: string; genre?: string; scope?: string };

  return db.tracks.filter(
    (t) =>
      t.visibility === "public" &&
      t.state === "ready" &&
      canSee(c.me)(t) &&
      !isMuted(c.me, t.user.id) &&
      (!q.tag || t.tags.includes(q.tag)) &&
      (!q.genre || t.genre?.toLowerCase() === q.genre.toLowerCase()) &&
      (q.scope !== "local" || t.isLocal),
  );
};

const stream = (ids: string[], c: Context, show: (t: Track) => boolean = () => true) => {
  const items = [
    ...db.tracks
      .filter((t) => ids.includes(t.user.id) && t.visibility === "public" && t.state === "ready")
      .map((t) => ({
        id: `t-${t.id}`,
        type: "track" as const,
        actor: publicUser(findUser(t.user.id)),
        at: t.publishedAt!,
        track: showTrack(c.me)(t),
      })),
    ...ids.flatMap((u) =>
      [...(db.reposts.get(u) ?? [])].flatMap((tid, i) => {
        const t = db.tracks.find((x) => x.id === tid);

        return t
          ? [
              {
                id: `r-${u}-${tid}`,
                type: "repost" as const,
                actor: publicUser(findUser(u)),
                at: iso(2 + i * 13),
                track: showTrack(c.me)(t),
              },
            ]
          : [];
      }),
    ),
  ];

  return paged(
    items.filter((item) => show(item.track)).sort((a, b) => b.at.localeCompare(a.at)),
    c.query,
  );
};

export const streamsHandlers: Handlers = {
  getFeed: (c) =>
    stream(
      [
        c.me!.id,
        ...[...(db.follows.get(c.me!.id) ?? [])]
          .filter(([, s]) => s === "following")
          .map(([u]) => u)
          .filter((u) => !isMuted(c.me, u)),
      ],
      c,
      (t) => !isMuted(c.me, t.user.id),
    ),
  listUserStream: (c) => stream([findUser(c.params.ref!).id], c),
  listLatestTracks: (c) => paged(publicTracks(c).sort(newest).map(showTrack(c.me)), c.query),
  listTrendingTracks: (c) =>
    paged(
      publicTracks(c)
        .sort((a, b) => b.counts.likes - a.counts.likes)
        .map(showTrack(c.me)),
      c.query,
    ),
  listTrendingTags: (c) => {
    const n = new Map<string, number>();

    for (const t of db.tracks) {
      for (const g of t.tags) {
        n.set(g, (n.get(g) ?? 0) + 1);
      }
    }

    return {
      items: [...n]
        .sort((a, b) => b[1] - a[1])
        .slice(0, (c.query as { limit: number }).limit)
        .map(([tag, tracks]) => ({ tag, tracks })),
    };
  },
  search: (c) => {
    const { q, type, limit, offset } = c.query as {
      q: string;
      type: string;
      limit: number;
      offset: number;
    };
    const n = q.toLowerCase().replace(/^[@#]/, "");
    const hit = (...s: (string | null)[]) => s.some((x) => x?.toLowerCase().includes(n));
    const cut = <X>(k: string, a: X[]) =>
      type === "all" || type === k ? a.slice(offset, offset + limit) : [];

    return {
      tracks: cut(
        "tracks",
        db.tracks
          .filter(
            (t) =>
              t.visibility === "public" &&
              canSee(c.me)(t) &&
              hit(t.title, t.genre, t.user.displayName, ...t.tags),
          )
          .map(showTrack(c.me)),
      ),
      users: cut("users", db.users.filter((u) => hit(u.displayName, u.handle)).map(publicUser)),
      playlists: cut(
        "playlists",
        db.playlists
          .filter((p) => p.visibility === "public" && hit(p.title))
          .map(showPlaylist(c.me)),
      ),
    };
  },
  findRemoteAccount: (c) => {
    const { account } = c.query as { account: string };
    const server = account.split("@").at(-1)!;

    if (server === "down.example") {
      throw new Fail(
        502,
        "remote_unavailable",
        "down.example doesn't know this account, or it isn't answering.",
      );
    }

    return { template: `https://${server}/authorize_interaction?uri={uri}` };
  },
  resolve: async (c) => {
    const q = (c.query as { q: string }).q;

    await new Promise((r) => setTimeout(r, 400));
    const u = db.users.find((x) => x.handle === q.replace(/^@/, "") || x.originalUrl === q);

    if (u) {
      return { type: "user", user: showProfile(c.me)(u) };
    }

    const t = db.tracks.find((x) => x.originalUrl === q);

    if (t) {
      return { type: "track", track: showTrack(c.me)(t) };
    }

    if (q.includes("down.example")) {
      throw new Fail(502, "remote_unavailable", "down.example isn't answering. Try again later.");
    }

    throw missing();
  },
};
