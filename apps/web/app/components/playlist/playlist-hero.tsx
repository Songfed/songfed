import { PlayButton } from "~/components/track/play-button";
import { PlayError } from "~/components/track/play-error";
import { PrivacyBadge } from "~/components/track/privacy-badge";
import { Artwork, HeroBackground } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import { Rich } from "~/components/ui/rich";
import { Time } from "~/components/ui/time";
import { Waveform } from "~/components/waveform/waveform";
import type { PlaylistDetail } from "~/lib/api/client";
import { playlistArt } from "~/lib/cover";
import { clock } from "~/lib/format";
import { t } from "~/lib/i18n";
import { usePlayer } from "~/lib/player/store";

/** The dark top of a playlist page, with the waveform of the track that plays or would play first. */
export function PlaylistHero({ playlist: p }: { playlist: PlaylistDetail }) {
  const current = usePlayer((s) => (s.source === p.path ? s.queue[s.index]?.id : undefined));
  const lead = p.tracks.find((t) => t.id === current) ?? p.tracks.find((t) => t.state === "ready");
  const next = lead?.id === current ? "playlist.summaryNow" : "playlist.summaryFirst";
  const totalSeconds = p.tracks.reduce((sum, t) => sum + (t.durationMs ?? 0), 0) / 1000;

  return (
    <section className="hero on-dark" aria-label={t(`playlist.kind.${p.kind}`)}>
      <HeroBackground src={p.artworkUrl} seed={p.covers[0]?.title ?? p.title} />
      <div className="wrap hero-in">
        <div className="hero-head">
          {lead && <PlayButton track={lead} list={p.tracks} source={p.path} size={64} />}
          <div className="labels">
            <h1>
              <span>{p.title}</span>
            </h1>
            <p>
              <span>
                <Byline user={p.user} />
              </span>
            </p>
          </div>
          <div className="hero-meta">
            <Time iso={p.updatedAt} />
            <PrivacyBadge value={p.visibility} />
          </div>
        </div>
        <div className="hero-art">
          <Artwork art={playlistArt(p)} eager />
        </div>
        <div className="hero-wave">
          <p className="set-summary">
            <Rich
              text={lead ? next : "playlist.summary"}
              values={{
                kind: t(`playlist.kind.${p.kind}`),
                tracks: t("counts.tracks", { count: p.tracks.length }),
                duration: clock(totalSeconds),
                track: lead?.title,
              }}
              tags={{ kind: (name) => <b>{name}</b>, track: (title) => <b>{title}</b> }}
            />
          </p>
          {lead && <Waveform track={lead} list={p.tracks} source={p.path} size="hero" />}
          {lead && <PlayError track={lead} />}
        </div>
      </div>
    </section>
  );
}
