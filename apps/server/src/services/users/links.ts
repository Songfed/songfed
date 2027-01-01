import type { ProfileLink } from "@app/contract";
import { and, eq, isNull } from "drizzle-orm";
import sanitizeHtml from "sanitize-html";

import type { App } from "../../app.ts";
import { type StoredLink, users } from "../../db/schema/index.ts";
import { readRemote } from "../../lib/safe-fetch.ts";
import { activeUser, userPath, type UserRow } from "../../present/index.ts";

const MAX_PAGE_BYTES = 1024 * 1024;
const RECHECK_MS = 24 * 3_600_000;
/** How long a mark stays while its page doesn't answer. */
const KEEP_MARK_MS = 14 * RECHECK_MS;

/** What is known about a link stays when the profile is saved again with the same address. */
export const keepChecks = (before: StoredLink[], links: ProfileLink[]): StoredLink[] =>
  links.map(({ label, url }) => {
    const { verifiedAt, checkedAt } = before.find((link) => link.url === url) ?? {};

    return { label, url, verifiedAt, checkedAt };
  });

/** The addresses in a page's links and `<link>` elements that have rel="me". */
export function relMe(html: string): string[] {
  const found: string[] = [];
  const read = (tagName: string, attribs: Record<string, string>) => {
    if (attribs.href && /(^|\s)me(\s|$)/i.test(attribs.rel ?? "")) {
      found.push(attribs.href);
    }

    return { tagName, attribs };
  };

  sanitizeHtml(html, { allowedTags: [], transformTags: { a: read, link: read } });

  return found;
}

/**
 * The addresses that a page can link back to. A person on another server says themselves
 * where their page is, so it counts only when it is on the server that they come from.
 */
export function pagesOf({ config }: Pick<App, "config">, user: UserRow): string[] {
  if (user.domain === null) {
    return [`${config.origin}${userPath(user)}`, `${config.origin}/ap/users/${user.id}`];
  }

  if (!user.apId) {
    return [];
  }

  const own = user.url && new URL(user.url).origin === new URL(user.apId).origin;

  return own && user.url ? [user.apId, user.url] : [user.apId];
}

/** An address in one form, or null when it can't be read. */
function plain(href: string, base: string | URL) {
  if (!URL.canParse(href, base)) {
    return null;
  }

  const url = new URL(href, base);

  url.hash = "";

  return url.href.replace(/\/$/, "");
}

/** The same host, with or without "www", or one inside the other. */
function sameSite(a: URL, b: URL) {
  const [x, y] = [a, b].map((url) => url.host.replace(/^www\./, "")) as [string, string];

  return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
}

/**
 * Whether the page behind a link has a rel="me" link to one of these addresses. A page on another
 * site doesn't count: many sites send visitors on to any address that their link names, and the
 * mark would then stand next to the name of a site that has nothing to do with the person.
 */
async function linksBack(app: App, link: string, pages: string[]) {
  const { url, text } = await readRemote(app.config, link, {
    accept: "text/html",
    maxBytes: MAX_PAGE_BYTES,
  });

  if (!sameSite(url, new URL(link))) {
    return false;
  }

  const wanted = pages.map((page) => plain(page, page));

  return relMe(text).some((href) => {
    const target = plain(href, url);

    if (!target) {
      return false;
    }

    // Names on this server work in any case.
    const ours = target.startsWith(`${app.config.origin}/`);

    return wanted.includes(ours ? target.toLowerCase() : target);
  });
}

/** Looks at someone's links again, if that wasn't done in the past day. */
export async function queueLinkCheck(app: App, user: UserRow) {
  const old = Date.now() - RECHECK_MS;

  if (user.links.every((link) => Date.parse(link.checkedAt ?? "") > old)) {
    return;
  }

  await app.jobs.add("verify-links", { userId: user.id }, { key: user.id });
}

/** Marks the links whose page links back to the profile. */
export async function verifyLinks(app: App, userId: string) {
  const [user] = await app.db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), activeUser));

  if (!user || user.links.length === 0) {
    return;
  }

  const pages = pagesOf(app, user);
  const checked = new Map(
    await Promise.all(
      user.links.map(async ({ url }) => {
        const answer = await linksBack(app, url, pages).catch(() => null);

        return [url, answer] as const;
      }),
    ),
  );
  const now = new Date().toISOString();

  await app.db.transaction(async (tx) => {
    // The links can have changed while their pages were read.
    const [current] = await tx
      .select({ links: users.links })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .for("update");

    if (!current) {
      return;
    }

    const links = current.links.map((link) => {
      const answer = checked.get(link.url);

      if (answer === undefined) {
        return link;
      }

      // A site that is down for a moment doesn't lose its mark.
      const keep = Date.now() - Date.parse(link.verifiedAt ?? "") < KEEP_MARK_MS;

      if (answer === null) {
        return { ...link, verifiedAt: keep ? link.verifiedAt : undefined, checkedAt: now };
      }

      return { ...link, verifiedAt: answer ? now : undefined, checkedAt: now };
    });

    await tx.update(users).set({ links }).where(eq(users.id, userId));
  });
}
