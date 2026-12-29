import { t } from "@app/i18n/node";
import { Announce, Audio, Create, isActor, Note, type Object as APObject } from "@fedify/vocab";

import type { App } from "../../app.ts";
import { AppError } from "../../lib/errors.ts";
import type { TrackRow, UserRow } from "../../present/index.ts";
import { createContext } from "../objects.ts";
import { queueBackfill } from "./backfill.ts";
import { signedLoader } from "./loaders.ts";
import { actorById, persistActor } from "./people.ts";
import { persistTrack } from "./tracks.ts";

/** Turns `@user@domain` or a URL into something Fedify can look up. */
async function lookupTarget(app: App, query: string): Promise<string | URL> {
  const handle = /^@?([^@\s/]+)@([^@\s/]+)$/.exec(query);
  if (!handle) return query;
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
    if (self?.href) return new URL(self.href);
  }
  return `@${name}@${host}`;
}

/** Fetches a person or track from another server and saves it. */
export async function fetchRemote(
  app: App,
  query: string,
): Promise<{ user: UserRow } | { track: TrackRow; user: UserRow } | null> {
  const ctx = createContext(app);
  const documentLoader = await signedLoader(ctx);
  const loaders = { documentLoader };
  let object: APObject | null;
  try {
    object = await ctx.lookupObject(await lookupTarget(app, query), loaders);
  } catch (error) {
    app.log.info({ err: error }, "remote lookup failed");
    throw new AppError("remote_unavailable", t("errors.otherServerSilent"));
  }
  if (object instanceof Create || object instanceof Announce)
    object = await object.getObject(loaders);
  if (!object) return null;
  if (isActor(object)) {
    const user = await persistActor(app, object, loaders);
    if (user) await queueBackfill(app, user);
    return user ? { user } : null;
  }
  if (!(object instanceof Audio || object instanceof Note)) return null;
  const source = object;
  const owner = await actorById(
    app,
    source.attributionId,
    () => source.getAttribution(loaders),
    loaders,
  );
  const track = owner && (await persistTrack(app, source, owner, loaders));
  return track ? { track, user: owner } : null;
}
