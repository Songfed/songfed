import { X } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Avatar } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { api, type Comment, type Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { clock } from "~/lib/format";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";
import { toastError } from "~/lib/toast";

import { CommentGate } from "./comment-gate";
import { useCommentMoment } from "./use-comment-moment";

export function CommentBox({
  track,
  at,
  parent,
  onDone,
  onAt,
}: {
  track: Track;
  at: number | null;
  /** The comment being replied to. Replies are not pinned to a moment. */
  parent?: Comment;
  onDone: (c: Comment) => void;
  onAt?: (at: number | null) => void;
}) {
  const me = useMe();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const moment = useCommentMoment({
    track,
    picked: at,
    pick: onAt,
    isReply: !!parent,
    hasText: !!text,
  });
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (parent) {
      input.current?.focus();
    }
  }, [parent]);

  if (!me) {
    return parent ? null : <CommentGate track={track} />;
  }

  const label = parent
    ? t("comments.replyTo", { name: parent.user.displayName })
    : t("comments.write");
  const submit = async (e: FormEvent) => {
    e.preventDefault();

    if (!text.trim()) {
      return;
    }

    setBusy(true);

    try {
      const comment = await api.createComment({
        params: { id: track.id },
        body: {
          text: text.trim(),
          timestampMs: moment.time === null ? null : Math.round(moment.time * 1000),
          parentId: parent?.id ?? null,
        },
      });

      setText("");
      moment.restart();
      onDone(comment);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={cx("comment-box", parent && "is-reply")} onSubmit={submit}>
      <Avatar user={me} size={parent ? 28 : 40} />
      <div className="comment-input">
        <input
          ref={input}
          type="text"
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onFocus={moment.startWriting}
          onBlur={moment.stopWriting}
          placeholder={label}
          aria-label={label}
          autoComplete="off"
        />
        {moment.time !== null && (
          <span className="at-chip">
            {t("comments.at", { time: clock(moment.time) })}
            {moment.pinned && (
              <button
                type="button"
                aria-label={t("comments.unpin")}
                title={t("comments.unpin")}
                onClick={moment.unpin}
              >
                <X weight="bold" />
              </button>
            )}
          </span>
        )}
      </div>
      <Button type="submit" variant="solid" busy={busy} disabled={!text.trim()}>
        {parent ? t("comments.reply") : t("comments.send")}
      </Button>
    </form>
  );
}
