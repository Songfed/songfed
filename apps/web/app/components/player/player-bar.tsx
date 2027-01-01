import { useEffect } from "react";

import { player, usePlayer } from "~/lib/player/store";

import { PlayerControls } from "./player-controls";
import { usePlayerKeys } from "./use-player-keys";

const YEAR = 365 * 24 * 60 * 60;

export function PlayerBar() {
  const track = usePlayer((s) => s.queue[s.index] ?? null);

  useEffect(() => player.restore(), []);
  usePlayerKeys();
  useEffect(() => {
    document.documentElement.classList.toggle("has-player", !!track);
    // The queue is only known here, so this tells the server to leave room for the bar on the next load.
    document.cookie = `player=1; Path=/; Max-Age=${track ? YEAR : 0}; SameSite=Lax`;
  }, [track]);

  if (!track) {
    return <div className="player player-wait" />;
  }

  return <PlayerControls track={track} />;
}
