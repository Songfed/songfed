import type { Track } from "../api/client";
import { seconds } from "../format";
import { showInMediaSession } from "./media-session";
import { Playback } from "./playback";
import { insertAfterCurrent, notWaiting, queueFrom, without } from "./queue";
import { clearSession, readSession } from "./saved-session";
import { emptyPlayer, type Repeat, zeroTime } from "./types";

const nextRepeat: Record<Repeat, Repeat> = { off: "all", all: "one", one: "off" };

/** Playback, plus what people do with the queue and the settings of the player. */
export class Player extends Playback {
  /** Go to a moment of a track without starting the sound, unless something was already playing. */
  cue(track: Track, list: Track[], source: string, at: number) {
    this.restore(); // Pages can ask before the player is on the page, and the volume must be kept.

    if (this.track?.id === track.id) {
      return this.seek(at);
    }

    const playing = this.isActive();

    this.stateStore.set({ ...queueFrom(list, track), source });
    this.open(this.state.index, playing, at);
  }

  playNext(track: Track) {
    if (!this.track) {
      return this.play(track);
    }

    this.stateStore.set({ queue: insertAfterCurrent(this.state, track) });
    this.save();
  }

  /** To the end of the queue, leaving out what is already waiting there. */
  enqueue(tracks: Track[]): number {
    const more = notWaiting(this.state, tracks);

    if (!more.length) {
      return 0;
    }

    if (!this.track) {
      this.play(more[0]!, more);
    } else {
      this.stateStore.set({ queue: [...this.state.queue, ...more] });
      this.save();
    }

    return more.length;
  }

  remove(index: number) {
    if (index === this.state.index) {
      return;
    }

    this.stateStore.set(without(this.state, index));
    this.save();
  }

  clearUpcoming() {
    this.stateStore.set({ queue: this.state.queue.slice(0, this.state.index + 1) });
    this.save();
  }

  volume(v: number) {
    const volume = Math.min(1, Math.max(0, v));

    this.stateStore.set({ volume, muted: volume === 0 });

    if (this.audio) {
      this.audio.volume = volume;
      this.audio.muted = volume === 0 || this.isSeeking();
    }

    this.save();
  }
  mute() {
    const muted = !this.state.muted;

    this.stateStore.set({
      muted,
      volume: !muted && this.state.volume === 0 ? 0.5 : this.state.volume,
    });

    if (this.audio) {
      this.audio.muted = muted || this.isSeeking();
      this.audio.volume = this.state.volume;
    }

    this.save();
  }
  /** Whether it waits, in silence, for a moment that the browser hasn't loaded yet. */
  private isSeeking() {
    return this.seeker !== null && this.seeker.target !== null;
  }
  cycleRepeat() {
    this.stateStore.set({ repeat: nextRepeat[this.state.repeat] });
    this.save();
  }
  toggleShuffle() {
    this.stateStore.set({ shuffle: !this.state.shuffle });
    this.save();
  }

  /** Forget everything, for example after signing out. */
  reset() {
    this.wantsPlay = false;

    if (this.audio) {
      this.seeker?.start(null);
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }

    this.stateStore.set({ ...emptyPlayer, volume: this.state.volume, muted: this.state.muted });
    this.timeStore.set(zeroTime);
    clearSession();
  }

  /** For a player on another website: it leaves the visitor's own queue alone, and has no volume button. */
  standAlone() {
    this.remembers = false;
    this.volume(1);
  }

  /** Bring back the last track, paused, where it stopped. */
  restore() {
    if (this.track || !this.remembers) {
      return;
    }

    const saved = readSession();

    if (!saved) {
      return;
    }

    const { queue, index } = saved.state;

    this.stateStore.set({ ...saved.state, status: queue[index] ? "paused" : "idle" });
    const track = this.track;

    if (!track) {
      return;
    }

    this.timeStore.set({ current: saved.at, duration: seconds(track) });
    showInMediaSession(track, this);
  }
}
