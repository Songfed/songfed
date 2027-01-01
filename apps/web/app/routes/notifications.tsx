import {
  ArrowBendUpLeft,
  ArrowsClockwise,
  ChatCircle,
  Heart,
  UserCheck,
  UserPlus,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link, useRevalidator } from "react-router";

import { More } from "~/components/lists/more";
import { FollowRequest } from "~/components/people/follow-request";
import { Artwork } from "~/components/ui/artwork";
import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import { Empty } from "~/components/ui/empty";
import { Rich } from "~/components/ui/rich";
import { Time } from "~/components/ui/time";
import { api, type Notification } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { trackArt } from "~/lib/cover";
import { cx } from "~/lib/cx";
import { t, type TextKey } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { usePages } from "~/lib/use-pages";

import type { Route } from "./+types/notifications";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const [list, requests] = await Promise.all([
      a.listNotifications({ query: { limit: 30 } }),
      a.listFollowRequests({ query: { limit: 50 } }),
    ]);

    return { list, requests: requests.items };
  });
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("notifications.title"), noindex: true });

const kinds: Record<Notification["type"], [React.ReactNode, TextKey]> = {
  follow: [<UserPlus key="i" weight="fill" />, "notifications.kind.follow"],
  follow_request: [<UserPlus key="i" weight="fill" />, "notifications.kind.followRequest"],
  follow_accepted: [<UserCheck key="i" weight="fill" />, "notifications.kind.followAccepted"],
  like: [<Heart key="i" weight="fill" />, "notifications.kind.like"],
  repost: [<ArrowsClockwise key="i" weight="bold" />, "notifications.kind.repost"],
  comment: [<ChatCircle key="i" weight="fill" />, "notifications.kind.comment"],
  reply: [<ArrowBendUpLeft key="i" weight="bold" />, "notifications.kind.reply"],
};

export default function Notifications({ loaderData: { list, requests } }: Route.ComponentProps) {
  // Kept from the first render: marking as read must not hide what was new.
  const [first] = useState(list);
  const pages = usePages(first, (cursor) =>
    api.listNotifications({ query: { cursor, limit: 30 } }),
  );
  const { revalidate } = useRevalidator();
  const unread = first.items.some((n) => !n.read);

  useEffect(() => {
    if (unread) {
      api.markNotificationsRead().then(revalidate, () => {});
    }
  }, [unread, revalidate]);

  return (
    <div className="wrap narrow">
      <h1 className="page-title">{t("notifications.title")}</h1>
      {requests.length > 0 && (
        <section className="requests">
          <h2>{t("notifications.requests")}</h2>
          <ul>
            {requests.map((u) => (
              <FollowRequest key={u.id} user={u} />
            ))}
          </ul>
        </section>
      )}
      {!pages.items.length ? (
        <Empty title={t("notifications.empty")}>{t("notifications.emptyText")}</Empty>
      ) : (
        <ul className="notes">
          {pages.items.map((n) => (
            <li key={n.id} className={cx("note-row", !n.read && "is-new")}>
              <span className={`note-kind is-${n.type}`} aria-hidden="true">
                {kinds[n.type][0]}
              </span>
              <Avatar user={n.actor} size={40} link />
              <div className="note-text">
                <p>
                  {!n.read && <span className="sr">{t("notifications.isNew")} </span>}
                  <Rich
                    text={kinds[n.type][1]}
                    values={{
                      name: <Byline user={n.actor} />,
                      track: n.track && (
                        <Link
                          to={n.comment ? `${n.track.path}#comment-${n.comment.id}` : n.track.path}
                        >
                          {n.track.title}
                        </Link>
                      ),
                    }}
                  />
                </p>
                {n.comment && <p className="note-quote">{n.comment.text}</p>}
                <Time iso={n.createdAt} />
              </div>
              {n.track && (
                <Link to={n.track.path} tabIndex={-1} aria-hidden="true">
                  <Artwork art={trackArt(n.track)} size={48} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      <More pages={pages} />
    </div>
  );
}
