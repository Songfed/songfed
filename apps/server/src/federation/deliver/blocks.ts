import { Block } from "@fedify/vocab";

import type { App } from "../../app.ts";
import type { blocks } from "../../db/schema/index.ts";
import type { UserRow } from "../../present/index.ts";
import { actorUri, createContext, type Ctx } from "../objects.ts";
import { fragment, pairKey, sendTo, undo } from "./send.ts";

type BlockRow = typeof blocks.$inferSelect;
const blockActivity = (ctx: Ctx, row: BlockRow, target: UserRow) => {
  const actor = ctx.getActorUri(row.blockerId);

  return new Block({
    id: fragment(actor, `blocks/${row.id}`),
    actor,
    object: actorUri(ctx, target),
    to: actorUri(ctx, target),
  });
};

export async function block(app: App, row: BlockRow, target: UserRow) {
  const ctx = createContext(app);

  await sendTo(
    ctx,
    row.blockerId,
    target,
    blockActivity(ctx, row, target),
    pairKey(row.blockerId, target.id),
  );
}

export async function unblock(app: App, row: BlockRow, target: UserRow) {
  const ctx = createContext(app);
  const activity = blockActivity(ctx, row, target);

  await sendTo(ctx, row.blockerId, target, undo(activity), pairKey(row.blockerId, target.id));
}
