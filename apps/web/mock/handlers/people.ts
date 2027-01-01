import type { Handlers } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { db, findUser, getOrMake } from "../state.ts";
import { paged, showProfile } from "../views.ts";

export const peopleHandlers: Handlers = {
  getUser: (c) => showProfile(c.me)(findUser(c.params.ref!)),
  listFollowers: (c) => {
    const u = findUser(c.params.ref!);

    return paged(
      db.users.filter((x) => db.follows.get(x.id)?.get(u.id) === "following").map(publicUser),
      c.query,
    );
  },
  listFollowing: (c) => {
    const u = findUser(c.params.ref!);

    return paged(
      [...(db.follows.get(u.id) ?? [])]
        .filter(([, s]) => s === "following")
        .map(([i]) => publicUser(findUser(i))),
      c.query,
    );
  },
  follow: (c) => {
    const u = findUser(c.params.ref!);
    const f = getOrMake(db.follows, c.me!.id, () => new Map());

    if (!f.has(u.id)) {
      const now = u.isLocal && !u.requiresFollowApproval;

      f.set(u.id, now ? "following" : "requested");

      if (now) {
        u.counts.followers++;
      } else if (!u.isLocal) {
        setTimeout(() => {
          if (f.get(u.id) === "requested") {
            f.set(u.id, "following");
            u.counts.followers++;
          }
        }, 1500);
      }
    }

    return showProfile(c.me)(u);
  },
  unfollow: (c) => {
    const u = findUser(c.params.ref!);
    const f = db.follows.get(c.me!.id);

    if (f?.get(u.id) === "following") {
      u.counts.followers--;
    }

    f?.delete(u.id);

    return showProfile(c.me)(u);
  },
  listFollowRequests: (c) => paged(db.requests.get(c.me!.id) ?? [], c.query),
  acceptFollowRequest: (c) => {
    const u = findUser(c.params.ref!);

    db.requests.set(
      c.me!.id,
      (db.requests.get(c.me!.id) ?? []).filter((r) => r.id !== u.id),
    );
    getOrMake(db.follows, u.id, () => new Map()).set(c.me!.id, "following");
  },
  rejectFollowRequest: (c) => {
    const u = findUser(c.params.ref!);

    db.requests.set(
      c.me!.id,
      (db.requests.get(c.me!.id) ?? []).filter((r) => r.id !== u.id),
    );
  },
  block: (c) => {
    const u = findUser(c.params.ref!);

    getOrMake(db.blocks, c.me!.id, () => new Set()).add(u.id);
    db.follows.get(c.me!.id)?.delete(u.id);
    db.follows.get(u.id)?.delete(c.me!.id);

    return showProfile(c.me)(u);
  },
  unblock: (c) => {
    const u = findUser(c.params.ref!);

    db.blocks.get(c.me!.id)?.delete(u.id);

    return showProfile(c.me)(u);
  },
  mute: (c) => {
    const u = findUser(c.params.ref!);

    getOrMake(db.mutes, c.me!.id, () => new Set()).add(u.id);

    return showProfile(c.me)(u);
  },
  unmute: (c) => {
    const u = findUser(c.params.ref!);

    db.mutes.get(c.me!.id)?.delete(u.id);

    return showProfile(c.me)(u);
  },
  listMutes: (c) =>
    paged(
      [...(db.mutes.get(c.me!.id) ?? [])].map((u) => publicUser(findUser(u))),
      c.query,
    ),
  listBlocks: (c) =>
    paged(
      [...(db.blocks.get(c.me!.id) ?? [])].map((u) => publicUser(findUser(u))),
      c.query,
    ),
  listSuggestedUsers: (c) => ({
    items: db.users
      .filter(
        (u) =>
          u.id !== c.me?.id &&
          u.avatarUrl &&
          u.counts.followers > 500 &&
          !db.follows.get(c.me?.id ?? "")?.has(u.id),
      )
      .slice(0, (c.query as { limit: number }).limit)
      .map(showProfile(c.me)),
  }),
};
