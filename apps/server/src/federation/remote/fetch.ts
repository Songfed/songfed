import { t } from "@app/i18n/node";
import {
  Announce,
  Audio,
  Create,
  isActor,
  Note,
  type Object as APObject,
  Video,
} from "@fedify/vocab";

import type { App } from "../../app.ts";
import { AppError } from "../../lib/errors.ts";
import type { TrackRow, UserRow } from "../../present/index.ts";
import { createContext } from "../objects.ts";
import { queueBackfill } from "./backfill.ts";
import { signedLoader } from "./loaders.ts";
import { persistActor } from "./people.ts";
import { persistTrack } from "./tracks.ts";
import { ownerOf } from "./videos.ts";

/** Turns `@user@domain` or a URL into something Fedify can look up. */
async function lookupTarget(app: App, query: string): Promise<string | URL> {
  const handle = /^@?([^@\s/]+)@([^@\s/]+)$/.exec(query);

  if (!handle) {
    return query;
  }

  const [, name = "", host = ""] = handle;

  if (app.config.FEDERATION_ALLOW_PRIVATE && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
    // Local test servers speak plain HTTP, which acct: lookups never use.
    const response = await fetch(
      `http://${host}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${name}@${host}`)}`,
    );
    const links = response.ok
      ? ((await response.json()) as { links?: { rel: string; type?: string; href?: string }[] })
          .links
      : [];
    const self = links?.find((link) => link.rel === "self" && link.href);

    if (self?.href) {
      return new URL(self.href);
    }
  }

  return `@${name}@${host}`;
}

type Found = { user: UserRow } | { track: TrackRow; user: UserRow };

/** Fetches a person or track from another server and saves it. */
export async function fetchRemote(
  app: App,
  query: string,
  { backfill = true } = {},
): Promise<Found | null> {
  const ctx = createContext(app);
  const documentLoader = await signedLoader(ctx);
  const loaders = { documentLoader };
  const silent = (error: unknown) => {
    app.log.info({ err: error }, "remote lookup failed");
    throw new AppError("remote_unavailable", t("errors.otherServerSilent"));
  };
  let object: APObject | null;

  try {
    object = await ctx.lookupObject(await lookupTarget(app, query), loaders);

    if (object instanceof Create || object instanceof Announce) {
      object = await object.getObject(loaders);
    }
  } catch (error) {
    return silent(error);
  }

  if (!object) {
    return null;
  }

  if (isActor(object)) {
    const user = await persistActor(app, object, loaders);

    if (user && backfill) {
      await queueBackfill(app, user);
    }

    return user ? { user } : null;
  }

  if (!(object instanceof Audio || object instanceof Note || object instanceof Video)) {
    return null;
  }

  const owner = await ownerOf(app, object, loaders);
  const track =
    owner &&
    (await persistTrack(app, object, owner, loaders).catch((error) => {
      // The rest of a video is asked for while saving it. Our own trouble stays our own.
      if (error instanceof Error && error.name === "FetchError") {
        return silent(error);
      }

      throw error;
    }));

  return track ? { track, user: owner } : null;
}
