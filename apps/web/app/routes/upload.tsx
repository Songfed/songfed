import { Link } from "react-router";

import { Rich } from "~/components/ui/rich";
import { ConfirmEmail } from "~/components/upload/confirm-email";
import { DropZone } from "~/components/upload/drop-zone";
import { UploadDetails } from "~/components/upload/upload-details";
import { useUpload } from "~/components/upload/use-upload";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";

import type { Route } from "./+types/upload";

export const loader = ({ request }: Route.LoaderArgs) => load(request, (a) => a.getMe());
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("upload.title"), noindex: true });

export default function Upload({ loaderData: me }: Route.ComponentProps) {
  const { limits, name: server, emailEnabled } = useInstance()!;
  const { job, problem, start, finished, discard } = useUpload(limits);

  if (emailEnabled && !me.emailVerified) {
    return (
      <div className="wrap narrow">
        <ConfirmEmail email={me.email} />
      </div>
    );
  }

  if (job) {
    return (
      <div className="wrap narrow">
        <UploadDetails
          job={job}
          license={me.defaultLicense}
          finished={finished}
          onRetry={() => void start(job.file)}
          onDiscard={() => void discard()}
        />
      </div>
    );
  }

  return (
    <div className="wrap narrow">
      <h1 className="page-title">{t("upload.title")}</h1>
      <DropZone limits={limits} problem={problem} onFile={(file) => void start(file)} />
      <p className="note">
        <Rich
          text="upload.rules"
          values={{ site: server }}
          tags={{ tracks: (label) => <Link to={`${me.path}/tracks`}>{label}</Link> }}
        />
      </p>
    </div>
  );
}
