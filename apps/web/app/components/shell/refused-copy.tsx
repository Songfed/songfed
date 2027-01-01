import { Button } from "~/components/ui/button";
import { Dialog } from "~/components/ui/dialog";
import { closeRefused, useRefused } from "~/lib/copy";
import { t } from "~/lib/i18n";

/** For a browser that refused to copy: the link, selected, ready to copy by hand. */
export function RefusedCopy() {
  const url = useRefused();

  return (
    <Dialog open={url !== null} onClose={closeRefused} title={t("copy.title")}>
      <p>{t("copy.text")}</p>
      <div className="field">
        <input
          type="text"
          readOnly
          value={url ?? ""}
          aria-label={t("copy.link")}
          autoFocus
          onFocus={(e) => e.target.select()}
        />
      </div>
      <div className="dialog-actions">
        <Button variant="solid" onClick={closeRefused}>
          {t("common.done")}
        </Button>
      </div>
    </Dialog>
  );
}
