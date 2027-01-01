import { useState } from "react";
import { Outlet } from "react-router";

import { ProfileActions } from "~/components/profile/profile-actions";
import { ProfileHero } from "~/components/profile/profile-hero";
import { ProfileSide } from "~/components/profile/profile-side";
import { ProfileTabs } from "~/components/profile/profile-tabs";
import { useBlock } from "~/components/profile/use-block";
import { ReportDialog } from "~/components/report-dialog";
import { Button } from "~/components/ui/button";
import { Confirm } from "~/components/ui/confirm";
import { Empty } from "~/components/ui/empty";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { feedLink, feedPath } from "~/lib/rss";

import type { Route } from "./+types/profile";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const p = { params: { ref: handleParam(params.handle) } };
    const [user, likes] = await Promise.all([
      a.getUser(p),
      a.listUserLikes({ ...p, query: { limit: 3 } }).catch(() => ({ items: [] })),
    ]);

    return { user, likes: likes.items };
  });

export const meta: Route.MetaFunction = ({ loaderData, matches, location }) => {
  const root = rootOf(matches);

  if (!loaderData) {
    return pageMeta(root, { title: t("profile.notFound"), noindex: true });
  }

  const u = loaderData.user;
  const url = (root?.origin ?? "") + u.path;

  return pageMeta(root, {
    title: `${u.displayName} (@${u.handle})`,
    description:
      u.bio ||
      t("profile.listen", {
        name: u.displayName,
        tracks: t("counts.tracks", { count: u.counts.tracks }),
        followers: t("counts.followers", { count: u.counts.followers }),
      }),
    path: location.pathname,
    image: u.avatarUrl,
    type: "profile",
    original: u.originalUrl,
    extra: [
      {
        tagName: "link",
        rel: "alternate",
        type: "application/activity+json",
        href: u.originalUrl ?? url,
      },
      ...(u.isLocal
        ? [
            feedLink((root?.origin ?? "") + feedPath(u), u.displayName),
            {
              "script:ld+json": {
                "@context": "https://schema.org",
                "@type": "ProfilePage",
                mainEntity: {
                  "@type": "Person",
                  name: u.displayName,
                  alternateName: `@${u.handle}`,
                  url,
                  description: u.bio,
                  ...(u.avatarUrl ? { image: new URL(u.avatarUrl, url).href } : {}),
                  sameAs: u.links.map((l) => l.url),
                },
              },
            },
          ]
        : []),
    ],
  });
};

export default function Profile({ loaderData: { user, likes } }: Route.ComponentProps) {
  const [dialog, setDialog] = useState<"report" | "block" | null>(null);
  const closeDialog = () => setDialog(null);
  const { block, unblock } = useBlock(user);

  return (
    <>
      <ProfileHero user={user} />
      <div className="wrap">
        <div className="profile-bar">
          <ProfileTabs user={user} />
          <ProfileActions
            user={user}
            onBlock={() => setDialog("block")}
            onUnblock={() => void unblock()}
            onReport={() => setDialog("report")}
          />
        </div>
        <div className="split">
          <div className="main-col">
            {user.viewer?.blocking ? (
              <Empty
                title={t("profile.blockedTitle", { name: user.displayName })}
                action={
                  <Button variant="solid" onClick={unblock}>
                    {t("profile.unblock")}
                  </Button>
                }
              >
                {t("profile.blockedText")}
              </Empty>
            ) : (
              <Outlet context={user} />
            )}
          </div>
          <ProfileSide user={user} likes={likes} />
        </div>
      </div>
      <ReportDialog
        target={{ targetType: "user", targetId: user.id }}
        title={t("report.named", { name: user.displayName })}
        open={dialog === "report"}
        onClose={closeDialog}
      />
      <Confirm
        open={dialog === "block"}
        onClose={closeDialog}
        title={t("profile.blockTitle", { name: user.displayName })}
        keep={t("common.cancel")}
        act={t("profile.block")}
        onConfirm={() => block(closeDialog)}
      >
        {t("profile.blockText")}
      </Confirm>
    </>
  );
}
