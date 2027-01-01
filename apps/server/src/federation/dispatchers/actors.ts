import { type Federation, importJwk } from "@fedify/fedify";
import { Tombstone } from "@fedify/vocab";
import { and, desc, eq, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { userKeys, users } from "../../db/schema/index.ts";
import { isUuid } from "../../lib/text.ts";
import { SUBSCRIBE } from "../../services/remote-account.ts";
import { instant, toActor } from "../objects.ts";
import { findLocal } from "./lookup.ts";

/** People as actors: their address, their handle and their public keys. */
export function serveActors(federation: Federation<void>, getApp: () => App) {
  // Lets people here follow from other servers' pages, by typing their own handle there.
  federation.setWebFingerLinksDispatcher(() => [
    { rel: SUBSCRIBE, template: `${getApp().config.origin}/authorize_interaction?uri={uri}` },
  ]);
  federation
    .setActorDispatcher("/ap/users/{identifier}", async (ctx, identifier) => {
      const user = await findLocal(getApp(), identifier);

      if (!user || user.suspendedAt) {
        return null;
      }

      if (user.deletedAt) {
        return new Tombstone({ id: ctx.getActorUri(identifier), deleted: instant(user.deletedAt) });
      }

      return toActor(getApp(), ctx, user);
    })
    .mapHandle(async (_ctx, username) => {
      const [user] = await getApp()
        .db.select()
        .from(users)
        .where(
          and(
            eq(users.username, username.toLowerCase()),
            isNull(users.domain),
            isNull(users.deletedAt),
            isNull(users.suspendedAt),
          ),
        );

      return user?.id ?? null;
    })
    .mapAlias((_ctx, resource) => {
      const name =
        resource.origin === getApp().config.origin
          ? /^\/@([a-z0-9_]+)\/?$/i.exec(resource.pathname)?.[1]
          : undefined;

      return name ? { username: name.toLowerCase() } : null;
    })
    .setKeyPairsDispatcher(async (_ctx, identifier) => {
      if (!isUuid(identifier)) {
        return [];
      }

      const rows = await getApp()
        .db.select()
        .from(userKeys)
        .where(eq(userKeys.userId, identifier))
        .orderBy(desc(userKeys.type));

      // RSA first: Mastodon and most others read only the first key.
      return Promise.all(
        rows.map(async (row) => ({
          privateKey: await importJwk(row.privateKey, "private"),
          publicKey: await importJwk(row.publicKey, "public"),
        })),
      );
    });
}
