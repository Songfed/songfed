import { MagnifyingGlass } from "@phosphor-icons/react";
import { Link } from "react-router";

import { PlayButton } from "~/components/track/play-button";
import { Artwork, HeroBackground } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import { Waveform } from "~/components/waveform/waveform";
import type { Track } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

/** The front door for signed-out visitors: a real track, big enough to want to press. */
export function Welcome({ lead, list }: { lead?: Track; list: Track[] }) {
  const instance = useInstance()!;
  const { tracks, users, knownServers } = instance.stats;

  return (
    <section className="welcome on-dark" aria-labelledby="welcome-title">
      <HeroBackground src={lead?.artworkUrl ?? null} seed={lead?.title ?? instance.domain} />
      <div className="wrap welcome-in">
        <div className="welcome-copy">
          <h1 id="welcome-title">{t("home.welcome", { site: instance.name })}</h1>
          <p>{instance.description || t("home.text")}</p>
          <div className="welcome-actions">
            {instance.registrationOpen && (
              <Link to="/register" className="btn btn-light btn-lg">
                {t("auth.createAccount")}
              </Link>
            )}
            <Link to="/search" className="btn btn-bar btn-lg">
              <MagnifyingGlass weight="bold" />
              <span>{t("home.search")}</span>
            </Link>
          </div>
          <p className="welcome-stats">
            {t(knownServers > 0 ? "home.statsConnected" : "home.stats", {
              tracks: t("counts.tracks", { count: tracks }),
              members: t("counts.members", { count: users }),
              servers: t("counts.otherServers", { count: knownServers }),
            })}
          </p>
        </div>
        {lead && (
          <div className="welcome-track">
            <Link to={lead.path} tabIndex={-1} aria-hidden="true" className="welcome-art">
              <Artwork art={trackArt(lead)} eager />
            </Link>
            <div className="welcome-now">
              <PlayButton track={lead} list={list} source="trending" size={60} />
              <div className="hero-titles">
                <h2>
                  <Link to={lead.path}>{lead.title}</Link>
                </h2>
                <p>
                  <Byline user={lead.user} />
                </p>
              </div>
            </div>
          </div>
        )}
        {lead && <Waveform track={lead} list={list} source="trending" size="hero" />}
      </div>
    </section>
  );
}
