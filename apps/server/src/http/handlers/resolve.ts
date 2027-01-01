import { t } from "@app/i18n/node";

import type { App } from "../../app.ts";
import { fetchRemote } from "../../federation/remote/fetch.ts";
import { AppError, notFound } from "../../lib/errors.ts";
import { decodePath } from "../../lib/text.ts";
import * as tracks from "../../services/tracks/index.ts";
import * as users from "../../services/users/index.ts";

/** Finds the person or track behind a handle or link, here or on another server. */
export async function resolve(app: App, q: string, viewer: string) {
  const user = async (ref: string) => ({
    type: "user" as const,
    user: await users.getProfile(app, ref, viewer),
  });

  // Our own pages and handles need no request.
  if (q.startsWith(`${app.config.origin}/@`)) {
    const [handle = "", slug, extra] = decodePath(new URL(q).pathname.slice(2)).split("/");

    if (extra) {
      throw notFound("page");
    }

    return slug
      ? { type: "track" as const, track: await tracks.getTrackBySlug(app, handle, slug, viewer) }
      : user(handle);
  }

  const bare = q.replace(/^@/, "");

  if (
    /^[a-z0-9_]+(@.+)?$/i.test(bare) &&
    (!bare.includes("@") || bare.toLowerCase().endsWith(`@${app.config.domain}`))
  ) {
    return user(bare);
  }

  if (!/^https?:\/\//.test(q) && !bare.includes("@")) {
    throw new AppError("validation_failed", t("errors.badAddress"));
  }

  const found = await fetchRemote(app, q);

  if (!found) {
    throw new AppError("not_found", t("errors.nothingAtAddress"));
  }

  return "track" in found
    ? { type: "track" as const, track: await tracks.getTrack(app, found.track.id, viewer) }
    : user(found.user.id);
}
