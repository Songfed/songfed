import {
  type Actor,
  Application,
  getActorHandle,
  isActor,
  type Object as APObject,
  PropertyValue,
  Service,
} from "@fedify/vocab";
import { and, eq, ne, sql } from "drizzle-orm";
import type { Temporal } from "temporal-polyfill";

import type { App } from "../../app.ts";
import { users } from "../../db/schema/index.ts";
import { isUniqueViolation } from "../../lib/errors.ts";
import { cleanHtml, htmlToText, httpUrl } from "../../lib/text.ts";
import type { UserRow } from "../../present/index.ts";
import { isDomainBlocked } from "../../services/domain-blocks.ts";
import { keepChecks } from "../../services/users/links.ts";
import type { Loaders } from "./loaders.ts";
import { imageOf, pageOf, text } from "./read.ts";

export const REFRESH_MS = 24 * 3_600_000;

/** Saves or refreshes a remote person. null when they can't be accepted. */
export async function persistActor(
  app: App,
  actor: Actor,
  loaders: Loaders = {},
): Promise<UserRow | null> {
  if (!actor.id || !actor.inboxId || !actor.preferredUsername) {
    return null;
  }

  if (actor.id.host === app.config.domain) {
    return null;
  }

  if (await isDomainBlocked(app, actor.id.host)) {
    return null;
  }

  const [known] = await app.db.select().from(users).where(eq(users.apId, actor.id.href));

  if (known?.deletedAt) {
    return null;
  }

  const handle =
    known?.username && known.domain
      ? { username: known.username, domain: known.domain }
      : await findHandle(app, actor, actor.id);

  if (!handle || !/^[\p{L}\p{N}_.-]{1,100}$/u.test(handle.username)) {
    return null;
  }

  const summary = cleanHtml(text(actor.summary, 20_000));
  const values = {
    ...handle,
    kind: kindOf(actor),
    displayName: text(actor.name, 100),
    bioHtml: summary,
    bio: htmlToText(summary),
    links: keepChecks(known?.links ?? [], await linksOf(actor, loaders)),
    avatar: await imageOf(actor, "icon", loaders),
    banner: await imageOf(actor, "image", loaders),
    requiresFollowApproval: actor.manuallyApprovesFollowers ?? false,
    apId: actor.id.href,
    url: pageOf(actor),
    inbox: actor.inboxId.href,
    sharedInbox: actor.endpoints?.sharedInbox?.href ?? null,
    outbox: actor.outboxId?.href ?? null,
    fetchedAt: new Date(),
  };

  return saveUser(app, values, actor.published);
}

/** null when the handle belongs to this server or to a blocked one. */
async function findHandle(app: App, actor: Actor, id: URL) {
  // WebFinger tells the handle's real domain, which can differ from the actor's host.
  // It always refuses private addresses, so local testing goes without.
  const handle = app.config.FEDERATION_ALLOW_PRIVATE
    ? null
    : await getActorHandle(actor, {
        trimLeadingAt: true,
        userAgent: app.config.userAgent,
      }).catch(() => null);
  const [name, host] = handle?.split("@") ?? [];
  const username = name || (actor.preferredUsername?.toString() ?? "");
  const domain = (host || id.host).toLowerCase();

  if (domain === app.config.domain || (await isDomainBlocked(app, domain))) {
    return null;
  }

  return { username, domain };
}

const kindOf = (actor: Actor): "service" | "person" =>
  actor instanceof Service || actor instanceof Application ? "service" : "person";

/** The links on a profile, up to eight. */
async function linksOf(actor: Actor, loaders: Loaders) {
  const links: UserRow["links"] = [];

  try {
    for await (const attachment of actor.getAttachments(loaders)) {
      if (!(attachment instanceof PropertyValue)) {
        continue;
      }

      const value = attachment.value?.toString() ?? "";
      const url = httpUrl(/href="([^"]+)"/.exec(value)?.[1] ?? htmlToText(value));
      const label = text(attachment.name, 50);

      if (url && label && links.length < 8) {
        links.push({ label, url: url.slice(0, 500) });
      }
    }
  } catch {
    // Links are optional.
  }

  return links;
}

type NewUser = typeof users.$inferInsert & { username: string; domain: string; apId: string };

async function saveUser(app: App, values: NewUser, published: Temporal.Instant | null) {
  const save = async (row: NewUser) => {
    const [saved] = await app.db
      .insert(users)
      .values(row)
      .onConflictDoUpdate({ target: users.apId, set: values })
      .returning();

    return saved ?? null;
  };

  try {
    return await save({
      ...values,
      createdAt: published ? new Date(published.epochMilliseconds) : new Date(),
    });
  } catch (error) {
    if (!isUniqueViolation(error, "users_remote_handle")) {
      throw error;
    }

    // The handle moved to a new actor (the server was set up again): retire the old one.
    // The same actor, saved by another lookup at the same moment, stays.
    await app.db
      .update(users)
      .set({
        username: sql`${users.username} || '-' || left(${users.id}::text, 8)`,
        deletedAt: new Date(),
      })
      .where(
        and(
          eq(users.username, values.username),
          eq(users.domain, values.domain),
          ne(users.apId, values.apId),
        ),
      );

    return save(values);
  }
}

/** The person behind an activity, fetched only when unknown or old. */
export async function actorById(
  app: App,
  id: URL | null,
  fetchActor: () => Promise<unknown>,
  loaders: Loaders = {},
) {
  if (!id) {
    return null;
  }

  const [known] = await app.db.select().from(users).where(eq(users.apId, id.href));
  const fresh = known?.fetchedAt && Date.now() - known.fetchedAt.getTime() < REFRESH_MS;

  if (known && (fresh || known.suspendedAt || known.deletedAt)) {
    return known.suspendedAt || known.deletedAt ? null : known;
  }

  const actor = await fetchActor().catch(() => null);

  if (!isActorObject(actor) || actor.id?.href !== id.href) {
    return known ?? null;
  }

  const saved = await persistActor(app, actor, loaders);

  return saved?.suspendedAt ? null : saved;
}

const isActorObject = (value: unknown): value is Actor =>
  typeof value === "object" && value !== null && isActor(value as APObject);
