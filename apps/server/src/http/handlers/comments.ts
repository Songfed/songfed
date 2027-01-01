import * as comments from "../../services/comments.ts";
import type { HandlersOf } from "./types.ts";

export const commentsHandlers: HandlersOf<"comments"> = {
  listComments: ({ app, viewer, params, query }) =>
    comments.listComments(app, params.id, viewer, query),
  createComment: ({ app, viewer, params, body }) => {
    app.limiter.take(`comment:${viewer.id}`, 20, 60);

    return comments.createComment(app, params.id, viewer, body);
  },
  deleteComment: ({ app, viewer, params }) => comments.deleteComment(app, params.id, viewer),
};
