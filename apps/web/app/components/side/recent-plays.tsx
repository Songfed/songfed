import { SideBlock } from "~/components/lists/side-block";
import { TrackMini } from "~/components/track/track-mini";
import type { Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";

export function RecentPlays({ tracks }: { tracks: Track[] }) {
  if (!tracks.length) {
    return null;
  }

  return (
    <SideBlock title={t("side.recent")} to="/library">
      <ul>
        {tracks.map((t) => (
          <TrackMini key={t.id} track={t} list={tracks} source="/library" />
        ))}
      </ul>
    </SideBlock>
  );
}
