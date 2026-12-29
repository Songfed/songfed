import type { Comment, Notification, Track } from "@app/contract";

import { publicUser, users } from "./people.ts";
import { iso, uid } from "./shared.ts";

export const seedNotifications = (tracks: Track[], comments: Comment[]): Notification[] =>
  (
    [
      ["comment", 10, 0, 3],
      ["like", 2, 0, null],
      ["repost", 6, 0, null],
      ["follow", 7, null, null],
      ["comment", 5, 0, 0],
      ["follow_accepted", 5, null, null],
      ["like", 3, 9, null],
    ] as [Notification["type"], number, number | null, number | null][]
  ).map(([type, u, t, c], i) => ({
    id: uid(5, i + 1),
    type,
    actor: publicUser(users[u]!),
    track: t === null ? null : tracks[t]!,
    comment: c === null ? null : comments[c]!,
    read: i > 2,
    createdAt: iso(1 + i * 7),
  }));
