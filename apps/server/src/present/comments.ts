import type * as api from "@app/contract";

import type { Config } from "../config.ts";
import type { CommentRow, UserRow } from "./rows.ts";
import { toUser } from "./users.ts";

export function toComment(
  config: Config,
  row: { comment: CommentRow; user: UserRow },
  viewer: { id: string; isModerator: boolean } | null,
  trackOwnerId: string,
): api.Comment {
  const { comment, user } = row;

  return {
    id: comment.id,
    trackId: comment.trackId,
    parentId: comment.parentId,
    user: toUser(config, user),
    text: comment.text,
    html: comment.html,
    timestampMs: comment.timestampMs,
    originalUrl: user.domain ? (comment.url ?? comment.apId) : null,
    canDelete:
      viewer !== null &&
      (viewer.id === user.id || viewer.id === trackOwnerId || viewer.isModerator),
    createdAt: comment.createdAt.toISOString(),
  };
}
