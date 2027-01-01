import type { Track } from "../api/client";
import { seconds } from "../format";

/** Seconds that must be heard before a play counts. For very short tracks, half of them is enough. */
const HEARD = 5;

/** Decides when a track was really listened to. Seeking does not count as listening. */
export class PlayCounter {
  private listened = 0;
  private lastTick = 0;
  private counted = false;
  private report: (trackId: string) => void;

  constructor(report: (trackId: string) => void) {
    this.report = report;
  }

  /** A track starts, or starts over. */
  restart(at = this.lastTick) {
    this.counted = false;
    this.listened = 0;
    this.lastTick = at;
  }

  /** The position moved without the sound in between being heard. */
  jumpTo(at: number) {
    this.lastTick = at;
  }

  /** The track played on to this position. */
  playedTo(at: number, track: Track | null) {
    const step = at - this.lastTick;

    if (step > 0 && step < 2) {
      this.listened += step;
    }

    this.lastTick = at;

    if (!track || this.counted) {
      return;
    }

    if (this.listened < Math.min(HEARD, (seconds(track) || 10) / 2)) {
      return;
    }

    this.counted = true;
    this.report(track.id);
  }
}
