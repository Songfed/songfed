import type { PlaylistDetail, Track } from "@app/contract";

import { publicUser, users } from "./people.ts";
import { iso, slugify, uid } from "./shared.ts";

export const seedPlaylists = (tracks: Track[]): PlaylistDetail[] =>
  (
    [
      [0, "Songs with doors in them", "Accidental percussion.", "playlist", [0, 9, 5, 3]],
      [
        1,
        "Kitchen Sessions",
        "Recorded between breakfast and the neighbours complaining.",
        "ep",
        [1, 10],
      ],
      [10, "Falling asleep", "", "playlist", [3, 15, 7, 0, 9]],
      [10, "Loud chores", "", "playlist", [4, 13, 1]],
    ] as const
  ).map(([u, title, description, kind, ids], i) => {
    const user = users[u]!;
    const set = ids.map((n) => tracks[n]!);
    const slug = slugify(title);

    return {
      id: uid(4, i + 1),
      slug,
      path: `${user.path}/sets/${slug}`,
      title,
      description,
      kind,
      visibility: i === 3 ? ("private" as const) : ("public" as const),
      user: publicUser(user),
      artworkUrl: null,
      covers: [],
      likes: 0,
      viewer: null,
      trackCount: set.length,
      durationMs: set.reduce((n, t) => n + (t.durationMs ?? 0), 0),
      createdAt: iso(300 + i),
      updatedAt: iso(40 + i * 30),
      tracks: set,
    };
  });
