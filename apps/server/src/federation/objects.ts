import type { Context } from "@fedify/fedify";
import {
  Application,
  Audio,
  Create,
  Document,
  Endpoints,
  Hashtag,
  Image,
  Link,
  Mention,
  Note,
  Person,
  PropertyValue,
  PUBLIC_COLLECTION,
  Service,
  Source,
} from "@fedify/vocab";
import { Temporal } from "temporal-polyfill";

import type { App } from "../app.ts";
import { escapeHtml, formatTime } from "../lib/text.ts";
import {
  audioUrl,
  type CommentRow,
  imageUrl,
  trackPath,
  type TrackRow,
  userPath,
  type UserRow,
} from "../present/index.ts";

export type Ctx = Context<void>;
export const createContext = (app: App): Ctx =>
  app.federation.createContext(new URL(app.config.origin), undefined);

export const LICENSE_URLS: Partial<Record<TrackRow["license"], string>> = {
  cc0: "https://creativecommons.org/publicdomain/zero/1.0/",
  "cc-by": "https://creativecommons.org/licenses/by/4.0/",
  "cc-by-sa": "https://creativecommons.org/licenses/by-sa/4.0/",
  "cc-by-nc": "https://creativecommons.org/licenses/by-nc/4.0/",
  "cc-by-nc-sa": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
  "cc-by-nd": "https://creativecommons.org/licenses/by-nd/4.0/",
  "cc-by-nc-nd": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
};

export const instant = (date: Date) => Temporal.Instant.fromEpochMilliseconds(date.getTime());

export const actorUri = (ctx: Ctx, user: Pick<UserRow, "id" | "apId">) =>
  user.apId ? new URL(user.apId) : ctx.getActorUri(user.id);
export const trackUri = (ctx: Ctx, track: Pick<TrackRow, "id" | "apId">) =>
  track.apId ? new URL(track.apId) : ctx.getObjectUri(Audio, { id: track.id });
export const commentUri = (ctx: Ctx, comment: Pick<CommentRow, "id" | "apId">) =>
  comment.apId ? new URL(comment.apId) : ctx.getObjectUri(Note, { id: comment.id });

const jpeg = (url: string | null) =>
  url ? new Image({ url: new URL(url), mediaType: "image/jpeg" }) : null;

export async function toActor(app: App, ctx: Ctx, user: UserRow) {
  const keys = await ctx.getActorKeyPairs(user.id);
  const page = new URL(userPath(user), app.config.origin);
  const Type = { instance: Application, service: Service, person: Person }[user.kind];

  return new Type({
    id: ctx.getActorUri(user.id),
    preferredUsername: user.username,
    name: user.displayName || user.username,
    summary: user.bioHtml || null,
    url: user.kind === "instance" ? new URL(app.config.origin) : page,
    icon: jpeg(imageUrl(app.config, user.avatar)),
    image: jpeg(imageUrl(app.config, user.banner)),
    attachments: user.links.map(
      ({ label, url }) =>
        new PropertyValue({
          name: label,
          value: `<a href="${escapeHtml(url)}" rel="me nofollow noopener noreferrer" target="_blank">${escapeHtml(url.replace(/^https?:\/\//, ""))}</a>`,
        }),
    ),
    published: instant(user.createdAt),
    manuallyApprovesFollowers: user.requiresFollowApproval,
    discoverable: user.kind !== "instance",
    indexable: user.kind !== "instance",
    inbox: ctx.getInboxUri(user.id),
    outbox: ctx.getOutboxUri(user.id),
    followers: ctx.getFollowersUri(user.id),
    following: ctx.getFollowingUri(user.id),
    endpoints: new Endpoints({ sharedInbox: ctx.getInboxUri() }),
    publicKey: keys[0]?.cryptographicKey,
    assertionMethods: keys.map((key) => key.multikey),
  });
}

const audience = (ctx: Ctx, userId: string, isPublic: boolean) =>
  isPublic
    ? { tos: [PUBLIC_COLLECTION], ccs: [ctx.getFollowersUri(userId)] }
    : { tos: [ctx.getFollowersUri(userId)], ccs: [PUBLIC_COLLECTION] };

/**
 * A track as an ActivityStreams Audio object.
 *
 * Mastodon shows Audio as its name, summary and link, and turns `attachment`
 * into a player, so the audio file is listed there as well as in `url`.
 */
export function toAudio(app: App, ctx: Ctx, track: TrackRow, user: UserRow): Audio {
  const { origin } = app.config;
  const file = new URL(audioUrl(app.config, track.id));
  const duration = track.durationMs
    ? Temporal.Duration.from({ seconds: Math.max(1, Math.round(track.durationMs / 1000)) })
    : null;
  const artwork = jpeg(imageUrl(app.config, track.artwork));
  const license = LICENSE_URLS[track.license];
  const urls = [
    new Link({ href: new URL(trackPath(user, track.slug), origin), mediaType: "text/html" }),
    new Link({ href: file, mediaType: "audio/mpeg" }),
  ];

  if (license) {
    urls.push(new Link({ href: new URL(license), rel: "license" }));
  }

  const changed = track.announcedAt !== null && track.updatedAt > track.announcedAt;

  return new Audio({
    id: trackUri(ctx, track),
    attribution: ctx.getActorUri(user.id),
    name: track.title,
    content: track.descriptionHtml,
    summary: track.descriptionHtml || null,
    source: new Source({ content: track.description, mediaType: "text/plain" }),
    urls,
    duration,
    image: artwork,
    icon: artwork,
    attachments: [
      new Document({
        url: file,
        mediaType: "audio/mpeg",
        name: track.title,
        duration,
        icon: artwork,
      }),
    ],
    tags: track.tags.map(
      (tag) =>
        new Hashtag({
          name: `#${tag}`,
          href: new URL(`/search?q=${encodeURIComponent(`#${tag}`)}`, origin),
        }),
    ),
    published: instant(track.publishedAt ?? track.createdAt),
    updated: changed ? instant(track.updatedAt) : null,
    ...audience(ctx, user.id, track.visibility === "public"),
  });
}

/** A new id each time, since servers ignore an activity id that they have seen. */
export const createActivity = (app: App, ctx: Ctx, track: TrackRow, user: UserRow) => {
  const object = toAudio(app, ctx, track, user);

  return new Create({
    id: new URL(
      `#create-${(track.announcedAt ?? track.publishedAt ?? track.createdAt).getTime()}`,
      trackUri(ctx, track),
    ),
    actor: ctx.getActorUri(user.id),
    object,
    published: object.published,
    tos: object.toIds,
    ccs: object.ccIds,
  });
};

export type CommentContext = {
  comment: CommentRow;
  user: UserRow;
  track: TrackRow;
  owner: UserRow;
  parent?: { comment: CommentRow; user: UserRow } | null;
};

/**
 * A comment as a Note that replies to the track or to another comment. A timed
 * comment starts with a link to that moment, which people on other servers can
 * click and which this software reads back (see readTimestamp).
 */
export function toNote(
  app: App,
  ctx: Ctx,
  { comment, user, track, owner, parent }: CommentContext,
): Note {
  const page = owner.domain
    ? new URL(track.url ?? track.apId ?? app.config.origin)
    : new URL(trackPath(owner, track.slug), app.config.origin);
  const mentioned = [parent?.user, owner].filter(
    (person, i, all): person is UserRow =>
      person !== undefined &&
      person.id !== user.id &&
      all.findIndex((other) => other?.id === person.id) === i,
  );
  const moment = new URL(page);
  let lead = mentioned
    .map((person) => {
      const href = person.domain
        ? (person.url ?? person.apId ?? "")
        : `${app.config.origin}${userPath(person)}`;

      return `<span class="h-card"><a href="${escapeHtml(href)}" class="u-url mention">@<span>${escapeHtml(person.username)}</span></a></span> `;
    })
    .join("");

  if (comment.timestampMs !== null) {
    moment.hash = `t=${Math.floor(comment.timestampMs / 1000)}`;
    lead += `<a href="${escapeHtml(moment.href)}">${formatTime(comment.timestampMs)}</a> `;
  }

  const people = mentioned.map((person) => actorUri(ctx, person));
  // Under an unlisted track a comment stays out of public timelines too.
  const addressed =
    track.visibility === "public"
      ? { tos: [PUBLIC_COLLECTION], ccs: [ctx.getFollowersUri(user.id), ...people] }
      : { tos: people, ccs: [PUBLIC_COLLECTION] };

  return new Note({
    id: commentUri(ctx, comment),
    attribution: ctx.getActorUri(user.id),
    replyTarget: parent ? commentUri(ctx, parent.comment) : trackUri(ctx, track),
    content: comment.html.replace(/^<p>/, () => `<p>${lead}`),
    source: new Source({ content: comment.text, mediaType: "text/plain" }),
    url: owner.domain
      ? commentUri(ctx, comment)
      : new URL(`${trackPath(owner, track.slug)}#comment-${comment.id}`, app.config.origin),
    published: instant(comment.createdAt),
    tags: mentioned.map(
      (person) =>
        new Mention({
          href: actorUri(ctx, person),
          name: `@${person.username}@${person.domain ?? app.config.domain}`,
        }),
    ),
    ...addressed,
  });
}
