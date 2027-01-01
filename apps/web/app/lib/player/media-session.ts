import type { Track } from "../api/client";

interface MediaControls {
  resume: () => Promise<void>;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seek: (to: number) => void;
}

/** Shows the track on the lock screen and in the system's media controls, and listens to their buttons. */
export function showInMediaSession(track: Track, player: MediaControls) {
  if (
    typeof navigator === "undefined" ||
    !("mediaSession" in navigator) ||
    typeof MediaMetadata === "undefined"
  ) {
    return;
  }

  const session = navigator.mediaSession;

  session.metadata = new MediaMetadata({
    title: track.title,
    artist: track.user.displayName,
    artwork: track.artworkUrl ? [{ src: new URL(track.artworkUrl, location.href).href }] : [],
  });
  session.setActionHandler("play", () => void player.resume());
  session.setActionHandler("pause", () => player.pause());
  session.setActionHandler("nexttrack", () => player.next());
  session.setActionHandler("previoustrack", () => player.previous());
  session.setActionHandler("seekto", (e) => {
    if (e.seekTime !== undefined) {
      player.seek(e.seekTime);
    }
  });
}
