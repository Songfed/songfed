import { ServerMark } from "~/components/ui/mark";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

import { OutLink } from "./out-link";

/** In place of the player when a track was deleted or made private, or the server has a problem. */
export function EmbedGone({ missing }: { missing: boolean }) {
  const server = useInstance()?.name ?? "";

  return (
    <main className="embed embed-gone">
      <ServerMark />
      <h1>{missing ? t("embed.gone") : t("connection.broken")}</h1>
      <OutLink to="/" className="text-btn">
        {t("common.openOn", { server })}
      </OutLink>
    </main>
  );
}
