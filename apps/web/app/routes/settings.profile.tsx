import { useOutletContext } from "react-router";

import { ProfileForm } from "~/components/settings/profile-form";
import { ProfileImages } from "~/components/settings/profile-images";
import type { Me } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/settings.profile";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.profile.title"), noindex: true });

export default function ProfileSettings() {
  const me = useOutletContext<Me>();

  return (
    <section>
      <ProfileImages me={me} />
      <ProfileForm me={me} />
    </section>
  );
}
