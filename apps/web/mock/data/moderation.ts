import type { Comment, Report, Track } from "@app/contract";

import { publicUser, users } from "./people.ts";
import { iso, uid } from "./shared.ts";

export const seedReports = (tracks: Track[], comments: Comment[]): Report[] => [
  {
    id: uid(6, 1),
    reporter: publicUser(users[10]!),
    targetType: "track",
    targetUser: publicUser(tracks[4]!.user),
    track: tracks[4]!,
    comment: null,
    reason: "copyright",
    details: "The vocal sample at 0:40 is from a commercial record.",
    status: "open",
    createdAt: iso(12),
  },
  {
    id: uid(6, 2),
    reporter: null,
    targetType: "comment",
    targetUser: publicUser(comments[7]!.user),
    track: null,
    comment: comments[7]!,
    reason: "spam",
    details: "",
    status: "resolved",
    createdAt: iso(90),
  },
];
