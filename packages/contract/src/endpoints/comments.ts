import { z } from "zod";

import * as s from "../schemas/index.ts";
import type { Endpoint } from "./endpoint.ts";
import { id } from "./params.ts";

export const commentsEndpoints = {
  listComments: {
    method: "GET",
    path: "/tracks/:id/comments",
    auth: "optional",
    tag: "Comments",
    summary: "Comments and replies",
    params: id,
    query: s.PageQuery.extend({
      limit: z.coerce.number().int().min(1).max(200).default(50),
      sort: z.enum(["newest", "oldest", "timestamp"]).default("newest"),
    }),
    response: s.page(s.Comment),
  },
  createComment: {
    method: "POST",
    path: "/tracks/:id/comments",
    auth: "required",
    confirmed: true,
    tag: "Comments",
    summary: "Comment or reply",
    params: id,
    body: s.CommentCreate,
    response: s.Comment,
    status: 201,
  },
  deleteComment: {
    method: "DELETE",
    path: "/comments/:id",
    auth: "required",
    tag: "Comments",
    summary: "Delete a comment",
    params: id,
  },
} as const satisfies Record<string, Endpoint>;
