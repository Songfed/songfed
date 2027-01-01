import { Link, useOutletContext } from "react-router";

import { FeedList } from "~/components/lists/feed-list";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.all";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listUserStream({ params: { ref: handleParam(params.handle) } }));

export default function All({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <FeedList
      first={loaderData}
      next={(cursor) => api.listUserStream({ params: { ref: user.handle }, query: { cursor } })}
      source={`${user.path}/all`}
      empty={
        user.viewer?.isSelf ? (
          <Empty
            title={t("profile.shareFirst")}
            action={
              <Link className="btn btn-solid btn-md" to="/upload">
                {t("profile.upload")}
              </Link>
            }
          >
            {t("profile.shareFirstText")}
          </Empty>
        ) : (
          <Empty title={t("profile.empty")}>
            {t("profile.emptyText", { name: user.displayName })}
          </Empty>
        )
      }
    />
  );
}
