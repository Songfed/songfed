import { PlayIcon } from "~/components/ui/play-icon";
import { shadesOf } from "~/lib/accent";
import { t } from "~/lib/i18n";

/** How a colour looks before it is saved, in both themes. */
export function ColorPreview({ color }: { color: string }) {
  return (
    <div className="color-preview" role="img" aria-label={t("server.colorPreview")}>
      {(["light", "dark"] as const).map((theme) => (
        <div key={theme} className={`is-${theme}`} style={shadesOf(color)}>
          <span className="play">
            <PlayIcon loading={false} playing={false} />
          </span>
          <b>1:12</b>
          <i />
          <span className="dot">3</span>
        </div>
      ))}
    </div>
  );
}
