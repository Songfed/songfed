import { Link } from "react-router";

import { Button } from "~/components/ui/button";
import { Empty } from "~/components/ui/empty";
import { Rich } from "~/components/ui/rich";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

/** Shown instead of the upload page until the address is confirmed. */
export function ConfirmEmail({ email }: { email: string }) {
  const sendAgain = () =>
    api
      .resendVerification()
      .then(() => toast(t("upload.emailSent")))
      .catch(toastError);

  return (
    <Empty
      page
      title={t("upload.confirm")}
      action={
        <Button variant="solid" onClick={sendAgain}>
          {t("upload.sendAgain")}
        </Button>
      }
    >
      <Rich
        text="upload.confirmText"
        values={{ email }}
        tags={{ settings: (label) => <Link to="/settings/sign-in">{label}</Link> }}
      />
    </Empty>
  );
}
