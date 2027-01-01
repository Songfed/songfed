import { Audio } from "@fedify/vocab";
import { and, eq, isNull, ne } from "drizzle-orm";

import type { App } from "../app.ts";
import { comments, tracks, users } from "../db/schema/index.ts";
import { INSTANCE_ACTOR_ID } from "../federation/instance.ts";
import { createContext } from "../federation/objects.ts";
import { decodePath } from "../lib/text.ts";
import { trackPath, userPath } from "../present/index.ts";

/** `/@alice/night-drive` to its ActivityPub address. */
export async function activityPubFor(app: App, path: string): Promise<URL | null> {
  const [name = "", slug, extra] = decodePath(path.slice(2))
    .replace(/\/$/, "")
    .toLowerCase()
    .split("/");

  if (extra || path.includes("\0") || path.includes("%00")) {
    return null;
  }

  const [user] = await app.db
    .select()
    .from(users)
    .where(
      and(eq(users.username, name.replace(`@${app.config.domain}`, "")), isNull(users.domain)),
    );

  if (!user) {
    return null;
  }

  const ctx = createContext(app);

  if (!slug) {
    return ctx.getActorUri(user.id);
  }

  const [track] = await app.db
    .select({ id: tracks.id })
    .from(tracks)
    .where(and(eq(tracks.userId, user.id), eq(tracks.slug, slug)));

  return track ? ctx.getObjectUri(Audio, { id: track.id }) : null;
}

/** The web page that shows an ActivityPub address. A private track's address has its title in it, so it gets none. */
export async function pageFor(app: App, path: string): Promise<string | null> {
  const [, kind, id] = /^\/ap\/(users|tracks|comments)\/([0-9a-f-]{36})$/.exec(path) ?? [];

  if (!kind || !id) {
    return null;
  }

  if (kind === "users") {
    if (id === INSTANCE_ACTOR_ID) {
      return "/";
    }

    const [user] = await app.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.domain)));

    return user ? userPath(user) : null;
  }

  const [row] =
    kind === "tracks"
      ? await app.db
          .select({ slug: tracks.slug, user: users })
          .from(tracks)
          .innerJoin(users, eq(users.id, tracks.userId))
          .where(and(eq(tracks.id, id), ne(tracks.visibility, "private")))
      : await app.db
          .select({ slug: tracks.slug, user: users })
          .from(comments)
          .innerJoin(tracks, eq(tracks.id, comments.trackId))
          .innerJoin(users, eq(users.id, tracks.userId))
          .where(and(eq(comments.id, id), ne(tracks.visibility, "private")));

  if (!row) {
    return null;
  }

  const page = trackPath(row.user, row.slug);

  return kind === "comments" ? `${page}#comment-${id}` : page;
}
