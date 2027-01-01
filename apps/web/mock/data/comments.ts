import type { Comment, Track } from "@app/contract";

import { publicUser, users } from "./people.ts";
import { html, iso, uid } from "./shared.ts";

const said: [
  track: number,
  user: number,
  seconds: number | null,
  text: string,
  hours: number,
  replyTo?: number,
][] = [
  [0, 5, 14, "That first chord. I checked, it's my neighbour's boiler too.", 4],
  [0, 2, 38, "pulled over to listen to this properly", 4],
  [0, 7, 61, "ここ、すごく好き", 3],
  [0, 10, 72, "The door!! Please never remove the door.", 3],
  [0, 0, null, "Mrs. Lindner has been informed and is very proud.", 2, 3],
  [0, 3, 97, "How are you getting that wobble without it going seasick?", 2],
  [
    0,
    0,
    null,
    "Two machines slightly disagreeing with each other. I just hold one of them back with a thumb.",
    1,
    5,
  ],
  [0, 9, 121, "crying on a bus, 10/10", 1],
  [0, 4, null, "We'd love to come and record that stairwell with nothing in it.", 1],
  [1, 3, 22, "the guitar just walked in and sat down", 20],
  [1, 6, 60, "Running this one in the next dispatch.", 18],
  [1, 10, 88, "My kids have asked for this eleven times today", 10],
  [2, 0, 40, "This is what the ring road deserves", 8],
  [3, 10, 64, "Bittern at 1:04!", 25],
  [3, 7, 120, "窓を開けて聞いています", 22],
  [4, 1, 31, "COUNCIL APPROVED", 40],
  [6, 3, 75, "that delay throw is rude", 60],
];

export const seedComments = (tracks: Track[]): Comment[] =>
  said.map(([t, u, at, text, h, reply], i) => ({
    id: uid(3, i + 1),
    trackId: tracks[t]!.id,
    parentId: reply === undefined ? null : uid(3, reply + 1),
    user: publicUser(users[u]!),
    text,
    html: html(text),
    timestampMs: at === null ? null : at * 1000,
    originalUrl: null,
    canDelete: false,
    createdAt: iso(h),
  }));
