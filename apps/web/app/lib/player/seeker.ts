/** How long a file may stay the same length before we believe that is all of it. */
const PATIENCE_MS = 8000;

/**
 * Moves an audio element to a moment. Firefox finds out how long some files are (the ones
 * PeerTube makes) only while it loads them, and stops at the last second it knows. For a
 * later moment, this waits there in silence, which makes Firefox load on, and then moves.
 */
export class Seeker {
  /** Where to go, once the browser has come that far. */
  target: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private audio: HTMLAudioElement;
  private isMuted: () => boolean;

  constructor(audio: HTMLAudioElement, isMuted: () => boolean) {
    this.audio = audio;
    this.isMuted = isMuted;
  }

  /** Before another file opens. */
  start(at: number | null) {
    this.finish();
    this.target = at;
  }

  to(at: number) {
    this.start(at);
    this.tryAgain();
  }

  /** To call when the browser knows the length, or a new one. */
  tryAgain() {
    const { audio, target } = this;

    if (target === null || audio.readyState < 1) {
      return;
    }

    // Lengths from other servers are rounded, so the last second may not exist.
    if (!(audio.duration + 1 < target)) {
      return this.arrive(target);
    }

    audio.muted = true;
    audio.currentTime = Math.max(0, audio.duration - 1);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.arrive(audio.duration - 1), PATIENCE_MS);
  }

  private arrive(at: number) {
    this.audio.currentTime = Math.max(0, at);
    this.finish();
  }

  private finish() {
    clearTimeout(this.timer);
    this.target = null;
    this.audio.muted = this.isMuted();
  }
}
