import { type ReactNode, useEffect } from "react";
import { useSearchParams } from "react-router";

import { PlayButton } from "~/components/track/play-button";
import { PlayError } from "~/components/track/play-error";
import { Artwork } from "~/components/ui/artwork";
import { Server } from "~/components/ui/byline";
import { ServerMark } from "~/components/ui/mark";
import { Waveform } from "~/components/waveform/waveform";
import type { Comment, Track, User } from "~/lib/api/client";
import type { Art } from "~/lib/cover";
import { t } from "~/lib/i18n";
import { useOneAtATime } from "~/lib/player/one-at-a-time";
import { player } from "~/lib/player/store";
import { useInstance } from "~/lib/session";

import { OutLink } from "./out-link";

/** The player that other websites show. It has nothing in it that needs an account. */
export function EmbedPlayer({
  title,
  path,
  user,
  art,
  track,
  list,
  comments,
  children,
}: {
  title: string;
  path: string;
  user: User;
  art: Art;
  /** The one that plays, or would play first. */
  track: Track | undefined;
  list: Track[];
  comments?: Comment[];
  children?: ReactNode;
}) {
  const server = useInstance()?.name ?? "";
  const autoplay = useSearchParams()[0].get("autoplay") === "1";

  useOneAtATime();
  useEffect(() => {
    player.standAlone();

    // Where the browser does not allow it, the player waits for a press.
    if (autoplay && track) {
      player.play(track, list, path);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  return (
    <main className="embed" aria-label={title}>
      <div className="embed-card">
        <OutLink to={path} className="embed-art" tabIndex={-1} aria-hidden="true">
          <Artwork art={art} eager />
        </OutLink>
        <div className="embed-head">
          {track && <PlayButton track={track} list={list} source={path} size={44} />}
          <div className="embed-titles">
            <p className="byline">
              <OutLink to={user.path} className="byline-name">
                {user.displayName}
              </OutLink>
              {user.domain && <Server domain={user.domain} />}
            </p>
            <h1>
              <OutLink to={path}>{title}</OutLink>
            </h1>
          </div>
          <OutLink
            to={path}
            className="embed-server"
            aria-label={t("common.openOn", { server })}
            title={t("common.openOn", { server })}
          >
            <ServerMark />
            <span>{server}</span>
          </OutLink>
        </div>
        <div className="embed-wave">
          {track ? (
            <Waveform track={track} list={list} source={path} comments={comments} />
          ) : (
            <p className="note">{t("playlist.nothingPlayable")}</p>
          )}
          {track && <PlayError track={track} />}
        </div>
      </div>
      {children}
    </main>
  );
}
