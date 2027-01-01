import { and, count, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import { tracks, users } from "../db/schema/index.ts";
import { IMAGE_TYPES } from "../media/images.ts";
import { imageUrl } from "../present/index.ts";
import { hasTerms } from "./policies.ts";
import { getSettings } from "./settings.ts";
import { AUDIO_TYPES } from "./tracks/upload.ts";

async function countEverything(app: App) {
  const [people] = await app.db
    .select({ n: count() })
    .from(users)
    .where(and(isNull(users.domain), isNull(users.deletedAt), ne(users.kind, "instance")));
  const [music] = await app.db
    .select({ n: count() })
    .from(tracks)
    .where(and(isNull(tracks.apId), eq(tracks.visibility, "public"), eq(tracks.state, "ready")));
  const [servers] = await app.db
    .select({ n: sql<number>`count(distinct domain)::int` })
    .from(users)
    .where(isNotNull(users.domain));

  return { users: people?.n ?? 0, tracks: music?.n ?? 0, knownServers: servers?.n ?? 0 };
}

export async function getInstance(app: App) {
  const { config } = app;
  const settings = await getSettings(app);

  return {
    name: settings.name,
    description: settings.description,
    domain: config.domain,
    version: config.version,
    contactEmail: settings.contactEmail,
    logoUrl: settings.logo ? imageUrl(config, settings.logo) : null,
    primaryColor: settings.primaryColor,
    showName: settings.showName,
    language: settings.language,
    registrationOpen: settings.registrationOpen,
    hasTerms: await hasTerms(app),
    emailEnabled: app.mailer.enabled,
    limits: {
      audioBytes: config.MAX_AUDIO_BYTES,
      imageBytes: config.MAX_IMAGE_BYTES,
      audioTypes: ["audio/*", ...AUDIO_TYPES],
      imageTypes: IMAGE_TYPES,
      trackDurationSeconds: config.MAX_TRACK_SECONDS,
    },
    stats: await app.cache.get("stats", 60, () => countEverything(app)),
  };
}
