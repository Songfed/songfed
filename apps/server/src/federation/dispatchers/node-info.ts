import brand from "@app/brand";
import type { Federation } from "@fedify/fedify";
import { and, count, eq, isNull, ne, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { comments, tracks, users } from "../../db/schema/index.ts";
import { getSettings } from "../../services/settings.ts";

const addressOrNone = (url: string) => (url ? new URL(url) : undefined);

/** Public facts about this server, which directories of servers read. */
export function serveNodeInfo(federation: Federation<void>, getApp: () => App) {
  federation.setNodeInfoDispatcher("/nodeinfo/2.1", async () => {
    const { db, config } = getApp();
    const localPeople = and(
      isNull(users.domain),
      isNull(users.deletedAt),
      ne(users.kind, "instance"),
    );
    const active = (days: number) =>
      sql<number>`(select count(distinct s.user_id)::int from sessions s where s.expires_at > now() + (60 - ${days}) * interval '1 day')`;
    const [people] = await db
      .select({ total: count(), month: active(30), halfyear: active(60) })
      .from(users)
      .where(localPeople);
    const [posts] = await db
      .select({ n: count() })
      .from(tracks)
      .where(and(isNull(tracks.apId), eq(tracks.visibility, "public")));
    const [replies] = await db.select({ n: count() }).from(comments).where(isNull(comments.apId));
    const settings = await getSettings(getApp());

    return {
      software: {
        name: brand.slug,
        version: config.version,
        repository: addressOrNone(brand.repositoryUrl),
        homepage: addressOrNone(brand.websiteUrl),
      },
      protocols: ["activitypub" as const],
      openRegistrations: settings.registrationOpen,
      usage: {
        users: {
          total: people?.total ?? 0,
          activeMonth: people?.month ?? 0,
          activeHalfyear: people?.halfyear ?? 0,
        },
        localPosts: posts?.n ?? 0,
        localComments: replies?.n ?? 0,
      },
      metadata: { nodeName: settings.name, nodeDescription: settings.description },
    };
  });
}
