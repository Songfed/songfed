import type { EndpointName, Profile } from "@app/contract";

import { Fail, missing } from "./errors.ts";
import { db } from "./state.ts";
import { showMe } from "./views.ts";

export interface Context {
  me: Profile | null;
  params: Record<string, string>;
  /** Checked by the contract; each handler says what it takes. */
  query: never;
  body: never;
  file: Buffer;
  type: string;
  setCookie: (v: string) => void;
  token: string;
}

/** One function for each endpoint of the contract. */
export type Handlers = Partial<Record<EndpointName, (c: Context) => unknown>>;

export const trackAsked = (c: Context, tid = c.params.id!) => {
  const t = db.tracks.find((x) => x.id === tid);

  if (!t || (t.user.id !== c.me?.id && t.visibility === "private")) {
    throw missing("That track");
  }

  return t;
};

/** Only the owner and moderators may change a track. */
export const trackToChange = (c: Context) => {
  const t = trackAsked(c);

  if (t.user.id !== c.me!.id && db.me.get(c.me!.id)?.role === "user") {
    throw new Fail(403, "forbidden", "Only the owner can do that.");
  }

  return t;
};

/** Keeps an uploaded picture and returns its address. */
export const storeFile = (c: Context) => {
  const key = `u${db.n++}`;

  db.files.set(key, { type: c.type, body: c.file });

  return `/media/file/${key}`;
};

export const signIn = (c: Context, u: Profile) => {
  const token = `t${db.n++}${Math.random().toString(36).slice(2)}`;

  db.sessions.set(token, u.id);
  c.setCookie(`session=${token}; Path=/; HttpOnly; SameSite=Lax`);

  return showMe(u);
};
