import { t } from "@app/i18n/node";

import type { App } from "../app.ts";
import { AppError } from "../lib/errors.ts";
import { readRemote } from "../lib/safe-fetch.ts";
import { httpUrl } from "../lib/text.ts";

/** The link that Mastodon and others have in WebFinger for "act on this from my account". */
export const SUBSCRIBE = "http://ostatus.org/schema/1.0/subscribe";

type WebFinger = { links?: { rel?: unknown; template?: unknown }[] };

/** Where someone with an account on another server can follow or answer something from here. */
export async function findRemoteAccount(app: App, account: string) {
  const [, name = "", host = ""] = /^@?([^@\s/]+)@([^@\s/?#]+)$/.exec(account) ?? [];

  if (!URL.canParse(`https://${host}`)) {
    throw new AppError("validation_failed", t("errors.badAddress"));
  }

  const local = app.config.FEDERATION_ALLOW_PRIVATE && /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const resource = encodeURIComponent(`acct:${name}@${host}`);
  const url = `${local ? "http" : "https"}://${host}/.well-known/webfinger?resource=${resource}`;
  let answer: WebFinger | null;

  try {
    const accept = "application/jrd+json, application/json";
    const { text } = await readRemote(app.config, url, { accept, maxBytes: 100_000 });

    answer = JSON.parse(text) as WebFinger | null;
  } catch (error) {
    app.log.info({ err: error }, "could not find an account on another server");
    throw new AppError("remote_unavailable", t("errors.accountNotFound", { server: host }));
  }

  const links = Array.isArray(answer?.links) ? answer.links : [];
  const template = links.find((link) => link?.rel === SUBSCRIBE)?.template;

  // The web UI sends people there, so nothing but a web address will do.
  if (typeof template !== "string" || !template.includes("{uri}") || !httpUrl(template)) {
    throw new AppError("not_found", t("errors.noRemoteActions", { server: host }));
  }

  return { template };
}
