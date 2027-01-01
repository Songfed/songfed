import { useEffect, useState } from "react";
import { useLocation } from "react-router";

import { More } from "~/components/lists/more";
import { Empty } from "~/components/ui/empty";
import { api, type Comment, type Page, type Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useRemoved } from "~/lib/removed";
import { usePages } from "~/lib/use-pages";

import { CommentThread } from "./comment-thread";

export function CommentList({
  track,
  first,
  total,
  extra,
  onAdd,
}: {
  track: Track;
  first: Page<Comment>;
  total: number;
  extra: Comment[];
  onAdd: (c: Comment) => void;
}) {
  const pages = usePages(first, (cursor) =>
    api.listComments({ params: { id: track.id }, query: { cursor } }),
  );
  const { hash } = useLocation();
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const removed = useRemoved();
  const seen = new Set<string>();
  const loaded = [...extra, ...pages.items].filter((c) => !seen.has(c.id) && seen.add(c.id));
  const all = loaded.filter((c) => !removed.has(c.id));
  const byId = new Set(all.map((c) => c.id));
  // A reply whose parent is on a later page, or gone, still deserves to be read.
  const roots = all.filter((c) => !c.parentId || !byId.has(c.parentId));
  const repliesTo = (id: string) =>
    all.filter((c) => c.parentId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const count = Math.max(0, total + extra.length - (loaded.length - all.length));

  useEffect(() => {
    if (!hash.startsWith("#comment")) {
      return;
    }

    const el = document.getElementById(hash.slice(1));

    el?.scrollIntoView({ block: "center" });
    el?.classList.add("is-target");
  }, [hash]);

  return (
    <section id="comments" className="comments" aria-labelledby="comments-title">
      <h2 id="comments-title">{count ? t("counts.comments", { count }) : t("comments.title")}</h2>
      {!roots.length && <Empty title={t("comments.empty")}>{t("comments.emptyText")}</Empty>}
      <ul>
        {roots.map((c) => (
          <CommentThread
            key={c.id}
            comment={c}
            replies={repliesTo(c.id)}
            track={track}
            replying={replyingTo === c.id}
            onReply={() => setReplyingTo(c.id)}
            onToggleReply={() => setReplyingTo(replyingTo === c.id ? null : c.id)}
            onReplied={(reply) => {
              setReplyingTo(null);
              onAdd(reply);
            }}
          />
        ))}
      </ul>
      <More pages={pages} auto={false} />
    </section>
  );
}
