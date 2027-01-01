import { type Context, type Handlers, trackAsked } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { db, findUser, getOrMake } from "../state.ts";
import { paged, showTrack } from "../views.ts";

const toggle =
  (m: Map<string, Set<string>>, key: "likes" | "reposts", on: boolean) => (c: Context) => {
    const t = trackAsked(c);
    const s = getOrMake(m, c.me!.id, () => new Set<string>());

    if (s.has(t.id) !== on) {
      if (on) {
        s.add(t.id);
      } else {
        s.delete(t.id);
      }

      t.counts[key] += on ? 1 : -1;
    }

    return showTrack(c.me)(t);
  };

export const likesHandlers: Handlers = {
  like: (c) => toggle(db.likes, "likes", true)(c),
  unlike: (c) => toggle(db.likes, "likes", false)(c),
  repost: (c) => toggle(db.reposts, "reposts", true)(c),
  unrepost: (c) => toggle(db.reposts, "reposts", false)(c),
  listLikers: (c) => {
    const t = trackAsked(c);

    return paged(db.users.filter((u) => db.likes.get(u.id)?.has(t.id)).map(publicUser), c.query);
  },
  listReposters: (c) => {
    const t = trackAsked(c);

    return paged(db.users.filter((u) => db.reposts.get(u.id)?.has(t.id)).map(publicUser), c.query);
  },
  listUserLikes: (c) =>
    paged(
      [...(db.likes.get(findUser(c.params.ref!).id) ?? [])].reverse().flatMap((i) => {
        const t = db.tracks.find((x) => x.id === i);

        return t ? [showTrack(c.me)(t)] : [];
      }),
      c.query,
    ),
  listUserReposts: (c) =>
    paged(
      [...(db.reposts.get(findUser(c.params.ref!).id) ?? [])].map((i) =>
        showTrack(c.me)(db.tracks.find((t) => t.id === i)!),
      ),
      c.query,
    ),
};
