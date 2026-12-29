import type { Comment, Track } from "~/lib/api/client";

import { CommentBox } from "./comment-box";
import { CommentRow } from "./comment-row";

/** A comment, the replies under it, and the box for writing another. */
export function CommentThread({
  comment,
  replies,
  track,
  replying,
  onReply,
  onToggleReply,
  onReplied,
}: {
  comment: Comment;
  replies: Comment[];
  track: Track;
  replying: boolean;
  onReply: () => void;
  onToggleReply: () => void;
  onReplied: (reply: Comment) => void;
}) {
  return (
    <li>
      <CommentRow c={comment} track={track} onReply={onToggleReply} />
      {(replies.length > 0 || replying) && (
        <ul className="replies">
          {replies.map((reply) => (
            <li key={reply.id}>
              <CommentRow c={reply} track={track} onReply={onReply} />
            </li>
          ))}
          {replying && (
            <li>
              <CommentBox track={track} at={null} parent={comment} onDone={onReplied} />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
