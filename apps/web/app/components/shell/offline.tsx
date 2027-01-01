import { useCallback, useEffect } from "react";
import { useLocation, useNavigate, useNavigation } from "react-router";

import { Button } from "~/components/ui/button";
import { Empty } from "~/components/ui/empty";
import { t } from "~/lib/i18n";
import { usePlayer } from "~/lib/player/store";

/** Stays inside the app, so the music isn't cut off, and carries on by itself once there is a connection. */
export function Offline() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const loading = useNavigation().state !== "idle";
  const playing = usePlayer((s) => s.status === "playing" || s.status === "loading");
  const again = useCallback(
    () => void navigate(pathname + search + hash, { replace: true }),
    [navigate, pathname, search, hash],
  );

  useEffect(() => {
    addEventListener("online", again);

    return () => removeEventListener("online", again);
  }, [again]);

  return (
    <div className="wrap">
      <title>{t("offline.title")}</title>
      <Empty
        page
        title={t("offline.title")}
        action={
          <Button variant="solid" busy={loading} onClick={again}>
            {t("common.tryAgain")}
          </Button>
        }
      >
        {t("offline.text")} {playing && t("offline.playing")}
      </Empty>
    </div>
  );
}
