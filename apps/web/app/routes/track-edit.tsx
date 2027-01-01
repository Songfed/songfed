import { data, useNavigate } from "react-router";

import { TrackForm } from "~/components/track-form/track-form";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { saveTrack } from "~/lib/save-track";
import { toast } from "~/lib/toast";

import type { Route } from "./+types/track-edit";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, async (a) => {
    await a.getMe();
    const track = await a.getUserTrack({
      params: { ref: handleParam(params.handle), slug: params.slug },
    });

    if (!track.viewer?.isOwner) {
      throw data({ message: "Not yours" }, { status: 403 });
    }

    return track;
  });
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("track.editTitle"), noindex: true });

export default function EditTrack({ loaderData: track }: Route.ComponentProps) {
  const navigate = useNavigate();

  return (
    <div className="wrap narrow">
      <h1 className="page-title">{t("track.editTitle")}</h1>
      <TrackForm
        track={track}
        submitLabel={t("track.saveChanges")}
        cancelTo={track.path}
        onSave={async (details, artwork) => {
          const next = await saveTrack(track.id, details, artwork);

          toast(t("track.saved"));
          await navigate(next.path, { replace: true });
        }}
      />
    </div>
  );
}
