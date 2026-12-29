import type { Federation } from "@fedify/fedify";
import {
  Accept,
  Announce,
  Block,
  Create,
  Delete,
  Flag,
  Follow,
  Like,
  Reject,
  Undo,
  Update,
} from "@fedify/vocab";

import type { App } from "../../app.ts";
import { INSTANCE_ACTOR_ID } from "../instance.ts";
import { onCreate, onDelete, onUpdate } from "./content.ts";
import { onFlag } from "./flag.ts";
import { onAccept, onBlock, onFollow, onReject } from "./follows.ts";
import { onAnnounce, onLike } from "./reactions.ts";
import { onUndo } from "./undo.ts";

/**
 * Incoming activities. Fedify has checked the signature, and that the actor is
 * who signed. Handlers still check that the actor owns what it changes.
 */
export function registerInbox(federation: Federation<void>, getApp: () => App) {
  federation
    .setInboxListeners("/ap/users/{identifier}/inbox", "/ap/inbox")
    .setSharedKeyDispatcher(() => ({ identifier: INSTANCE_ACTOR_ID }))
    .onError((_ctx, error) => getApp().log.warn({ err: error }, "inbox activity failed"))
    .onUnverifiedActivity((_ctx, activity) => {
      // A deleted account's key is gone, so its Delete can't be checked. Accept
      // the request, or the sender keeps retrying.
      if (activity instanceof Delete && activity.actorId?.href === activity.objectId?.href) {
        return new Response(null, { status: 202 });
      }
    })
    .on(Follow, (ctx, follow) => onFollow(getApp(), ctx, follow))
    .on(Accept, (ctx, accept) => onAccept(getApp(), ctx, accept))
    .on(Reject, (ctx, reject) => onReject(getApp(), ctx, reject))
    .on(Block, (ctx, block) => onBlock(getApp(), ctx, block))
    .on(Like, (ctx, like) => onLike(getApp(), ctx, like))
    .on(Announce, (ctx, announce) => onAnnounce(getApp(), ctx, announce))
    .on(Undo, (ctx, undo) => onUndo(getApp(), ctx, undo))
    .on(Create, (ctx, create) => onCreate(getApp(), ctx, create))
    .on(Update, (ctx, update) => onUpdate(getApp(), ctx, update))
    .on(Delete, (ctx, remove) => onDelete(getApp(), ctx, remove))
    .on(Flag, (ctx, flag) => onFlag(getApp(), ctx, flag));
}
