import { Avatar } from "~/components/ui/avatar";
import { api, type Me } from "~/lib/api/client";
import { bytes } from "~/lib/format";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

import { SavedImage } from "./saved-image";

export function ProfileImages({ me }: { me: Me }) {
  const { limits } = useInstance()!;
  return (
    <>
      <div className="images">
        <div>
          <p className="label">{t("settings.profile.avatar")}</p>
          <SavedImage
            round
            current={me.avatarUrl}
            save={(file) => api.setAvatar({ file })}
            remove={() => api.deleteAvatar()}
            label={t("settings.profile.avatarName")}
            fallback={<Avatar user={me} size={160} />}
          />
        </div>
        <div className="is-banner">
          <p className="label">{t("settings.profile.banner")}</p>
          <SavedImage
            current={me.bannerUrl}
            save={(file) => api.setBanner({ file })}
            remove={() => api.deleteBanner()}
            label={t("settings.profile.bannerName")}
          />
        </div>
      </div>
      <p className="field-hint">
        {t("settings.profile.imagesHint", { size: bytes(limits.imageBytes) })}
      </p>
    </>
  );
}
