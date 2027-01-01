import type {
  Comment,
  DomainBlock,
  FollowImport,
  Instance,
  Me,
  Notification,
  PlaylistDetail,
  PolicyKind,
  Profile,
  Report,
  Track,
  User,
} from "@app/contract";

import { seedComments } from "./data/comments.ts";
import { seedReports } from "./data/moderation.ts";
import { seedNotifications } from "./data/notifications.ts";
import { asMe, publicUser, users as seedUsers } from "./data/people.ts";
import { seedPlaylists } from "./data/playlists.ts";
import { HOST, iso } from "./data/shared.ts";
import { seedTracks } from "./data/tracks.ts";
import { missing } from "./errors.ts";
import { origin } from "./origin.ts";
import { piece } from "./pieces.ts";

export interface State {
  users: Profile[];
  tracks: Track[];
  comments: Comment[];
  playlists: PlaylistDetail[];
  notifications: Map<string, Notification[]>;
  reports: Report[];
  blocksDomains: DomainBlock[];
  likes: Map<string, Set<string>>;
  setLikes: Map<string, Set<string>>;
  suspended: User[];
  reposts: Map<string, Set<string>>;
  follows: Map<string, Map<string, "requested" | "following">>;
  blocks: Map<string, Set<string>>;
  mutes: Map<string, Set<string>>;
  followImport: FollowImport;
  history: Map<string, { id: string; at: string }[]>;
  requests: Map<string, User[]>;
  me: Map<string, Me>;
  passwords: Map<string, string>;
  sessions: Map<string, string>;
  files: Map<string, { type: string; body: Buffer }>;
  n: number;
  slow: number;
  failNext: number;
  closed: boolean;
  /** What the admin changed about the server. */
  settings: Partial<Instance>;
  policies: Map<PolicyKind, { text: string; updatedAt: string }>;
}

/** The same for every account. */
export const PASSWORD = "listen-loudly";

/** Everything the mock knows. In memory only; `reset` puts it back. */
export let db: State;

export function reset() {
  const users = structuredClone(seedUsers);
  const tracks = seedTracks((i) => piece(i).peaks, origin);
  const comments = seedComments(tracks);
  const by = (n: string) => users.find((u) => u.username === n)!;
  const [mara, listener, ada] = [by("mara"), by("listener"), by("ada")];

  db = {
    users,
    tracks,
    comments,
    playlists: seedPlaylists(tracks),
    reports: seedReports(tracks, comments),
    blocksDomains: [
      { domain: "spam.example", reason: "Bulk follow requests", createdAt: iso(800) },
    ],
    notifications: new Map([[mara.id, seedNotifications(tracks, comments)]]),
    likes: new Map([
      [listener.id, new Set([tracks[0]!.id, tracks[3]!.id, tracks[7]!.id])],
      [mara.id, new Set([tracks[3]!.id, tracks[2]!.id])],
      [by("june").id, new Set([tracks[0]!.id, tracks[1]!.id])],
      [by("teo").id, new Set([tracks[0]!.id])],
      [by("okoro").id, new Set([tracks[0]!.id, tracks[4]!.id])],
    ]),
    setLikes: new Map(),
    suspended: [],
    reposts: new Map([
      [mara.id, new Set([tracks[3]!.id, tracks[7]!.id])],
      [by("okoro").id, new Set([tracks[0]!.id])],
      [by("june").id, new Set([tracks[1]!.id])],
    ]),
    follows: new Map([
      [
        listener.id,
        new Map(
          ["mara", "okoro", "fieldnotes", "pilot"].map((n) => [by(n).id, "following" as const]),
        ),
      ],
      [
        mara.id,
        new Map([
          [by("okoro").id, "following" as const],
          [by("fieldnotes").id, "following" as const],
          [listener.id, "following" as const],
        ]),
      ],
    ]),
    blocks: new Map(),
    mutes: new Map(),
    followImport: { waiting: 0, failed: [] },
    history: new Map([
      [listener.id, [0, 6, 2, 5].map((i, k) => ({ id: tracks[i]!.id, at: iso(k + 1) }))],
    ]),
    requests: new Map([[mara.id, [publicUser(by("ines"))]]]),
    me: new Map([
      [mara.id, asMe(mara, "user")],
      [listener.id, asMe(listener, "user")],
      [ada.id, asMe(ada, "admin")],
    ]),
    passwords: new Map([mara, listener, ada].map((u) => [u.id, PASSWORD])),
    sessions: new Map(),
    files: new Map(),
    n: 1000,
    slow: 0,
    failNext: 0,
    closed: false,
    settings: {},
    policies: new Map(),
  };
}

/** The entry for a key, made first when there is none. */
export function getOrMake<K, V>(map: Map<K, V>, key: K, make: () => V): V {
  const found = map.get(key);

  if (found) {
    return found;
  }

  const made = make();

  map.set(key, made);

  return made;
}

export const newId = () => `0000000f-0000-4000-8000-${(db.n++).toString(16).padStart(12, "0")}`;
/** By id, handle or full address. */
export const findUser = (ref: string) => {
  const u = db.users.find(
    (x) =>
      x.id === ref ||
      x.handle === ref.toLowerCase().replace(/^@/, "") ||
      `${x.username}@${HOST}` === ref,
  );

  if (!u) {
    throw missing("That account");
  }

  return u;
};

reset();
