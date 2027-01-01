import type { Comment } from "@app/contract";

import { type Handlers, trackAsked } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { html } from "../data/shared.ts";
import { Fail, missing } from "../errors.ts";
import { db, findUser, newId } from "../state.ts";
import { isBlocked, paged, showComment } from "../views.ts";

const orders = {
  timestamp: (a: Comment, b: Comment) => (a.timestampMs ?? 1e12) - (b.timestampMs ?? 1e12),
  oldest: (a: Comment, b: Comment) => a.createdAt.localeCompare(b.createdAt),
  newest: (a: Comment, b: Comment) => b.createdAt.localeCompare(a.createdAt),
};

export const commentsHandlers: Handlers = {
  listComments: (c) => {
    const t = trackAsked(c);
    const order = orders[(c.query as { sort: keyof typeof orders }).sort];
    const all = db.comments
      .filter((x) => x.trackId === t.id && !isBlocked(c.me, x.user.id))
      .sort(order);

    return paged(all.map(showComment(c.me)), c.query);
  },
  createComment: (c) => {
    const t = trackAsked(c);
    const b = c.body as { text: string; timestampMs: number | null; parentId: string | null };
    const n: Comment = {
      id: newId(),
      trackId: t.id,
      parentId: b.parentId,
      user: publicUser(findUser(c.me!.id)),
      text: b.text,
      html: html(b.text),
      timestampMs: b.timestampMs,
      originalUrl: null,
      canDelete: true,
      createdAt: new Date().toISOString(),
    };

    db.comments.push(n);

    return n;
  },
  deleteComment: (c) => {
    const x = db.comments.find((k) => k.id === c.params.id);

    if (!x) {
      throw missing("That comment");
    }

    if (!showComment(c.me)(x).canDelete) {
      throw new Fail(403, "forbidden", "You can't delete that comment.");
    }

    db.comments = db.comments.filter((k) => k !== x && k.parentId !== x.id);
  },
};
