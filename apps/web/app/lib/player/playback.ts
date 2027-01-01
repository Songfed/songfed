import { t } from "~/lib/i18n";

import { api, type Track } from "../api/client";
import { seconds } from "../format";
import { showInMediaSession } from "./media-session";
import { Observable } from "./observable";
import { PlayCounter } from "./play-counter";
import { queueFrom, stepIndex } from "./queue";
import { saveSession } from "./saved-session";
import { Seeker } from "./seeker";
import { emptyPlayer, type PlayerState, type TimeState, zeroTime } from "./types";

/**
 * One audio element and one queue for the whole visit.
 * State and time are separate stores: time changes several times a second and only
 * the few components that draw it should re-render.
 */
export class Playback {
  protected stateStore = new Observable<PlayerState>(emptyPlayer);
  protected timeStore = new Observable<TimeState>(zeroTime);
  protected audio: HTMLAudioElement | null = null;
  private counter: PlayCounter;
  /** Whether it should be playing, also while the browser still loads or refuses. */
  protected wantsPlay = false;
  protected seeker: Seeker | null = null;
  private lastSave = 0;
  /** Whether this browser keeps the queue for the next page. */
  protected remembers = true;
  private makeAudio: () => HTMLAudioElement;

  constructor(
    makeAudio = () => new Audio(),
    report = (id: string) => void api.recordPlay({ params: { id } }).catch(() => {}),
  ) {
    this.makeAudio = makeAudio;
    this.counter = new PlayCounter(report);
  }

  get state() {
    return this.stateStore.value;
  }
  get time() {
    return this.timeStore.value;
  }
  get track(): Track | null {
    return this.state.queue[this.state.index] ?? null;
  }
  subscribe = this.stateStore.subscribe;
  subscribeTime = this.timeStore.subscribe;

  private element(): HTMLAudioElement {
    if (this.audio) {
      return this.audio;
    }

    const a = this.makeAudio();
    const seeker = new Seeker(a, () => this.state.muted);

    a.preload = "metadata";
    a.volume = this.state.volume;
    a.muted = this.state.muted;
    a.addEventListener("playing", () => {
      if (seeker.target !== null) {
        return;
      }

      this.counter.jumpTo(a.currentTime);
      this.stateStore.set({ status: "playing", error: null });
    });
    a.addEventListener("pause", () => {
      if (!a.ended && this.state.status !== "error" && !this.wantsPlay) {
        this.stateStore.set({ status: "paused" });
      }

      this.save();
    });
    a.addEventListener("waiting", () => {
      if (this.wantsPlay) {
        this.stateStore.set({ status: "loading" });
      }
    });

    for (const event of ["loadedmetadata", "durationchange"]) {
      a.addEventListener(event, () => {
        seeker.tryAgain();
        this.measure(a.duration);
      });
    }

    a.addEventListener("timeupdate", () => this.tick());
    a.addEventListener("progress", () =>
      this.timeStore.set({
        buffered: a.buffered.length ? a.buffered.end(a.buffered.length - 1) : 0,
      }),
    );
    a.addEventListener("ended", () => this.ended());
    a.addEventListener("error", () => {
      if (!this.track || !a.getAttribute("src")) {
        return;
      }

      this.wantsPlay = false;
      a.pause(); // Firefox plays on in silence when the sound device is lost
      this.stateStore.set({
        status: "error",
        error: this.track.user.domain
          ? t("player.serverSilent", { server: this.track.user.domain })
          : t("player.notLoaded"),
      });
    });
    this.audio = a;
    this.seeker = seeker;

    return a;
  }

  /** The browser's length is exact, but can start too short: see Seeker. */
  private measure(length: number) {
    if (!this.track || !Number.isFinite(length)) {
      return;
    }

    const known = seconds(this.track);

    this.timeStore.set({ duration: length + 1 < known ? known : length });
  }

  private tick() {
    const a = this.audio!;

    if (this.seeker!.target !== null) {
      return;
    }

    this.timeStore.set({ current: a.currentTime });
    this.counter.playedTo(a.currentTime, this.track);

    if (Date.now() - this.lastSave > 5000) {
      this.save();
    }
  }

  private ended() {
    if (this.state.repeat === "one") {
      this.counter.restart();
      this.seek(0);
      void this.resume();

      return;
    }

    if (!this.step(1)) {
      this.wantsPlay = false;
      this.timeStore.set({ current: 0 });
      this.stateStore.set({ status: "paused" });
    }
  }

  protected open(index: number, autoplay: boolean, at = 0) {
    const track = this.state.queue[index];

    if (!track) {
      return;
    }

    const a = this.element();

    this.counter.restart(at);
    this.seeker!.start(at > 0 ? at : null);
    this.wantsPlay = autoplay;
    this.stateStore.set({ index, status: autoplay ? "loading" : "paused", error: null });
    this.timeStore.set({ current: at, duration: seconds(track), buffered: 0 });

    if (!track.streamUrl) {
      this.wantsPlay = false;
      this.stateStore.set({ status: "error", error: t("player.notReady") });

      return;
    }

    a.src = track.streamUrl;
    a.load();

    if (autoplay) {
      void this.start();
    }

    showInMediaSession(track, this);
    this.save();
  }

  private async start() {
    this.wantsPlay = true;

    try {
      await this.element().play();
    } catch (err) {
      const name = (err as Error)?.name;

      // AbortError means another track replaced this one; the new one reports for itself.
      if (name === "AbortError") {
        return;
      }

      this.wantsPlay = false;

      if (name === "NotAllowedError") {
        this.stateStore.set({ status: "paused" });
      } else {
        this.stateStore.set({
          status: "error",
          error: this.state.error ?? t("player.failed"),
        });
      }
    }
  }

  /** Start a track inside the list it was shown in, so next and previous follow the page. */
  play(track: Track, list: Track[] = [track], source: string | null = null, at?: number) {
    if (this.track?.id === track.id) {
      if (source && source !== this.state.source) {
        this.adopt(track, list, source);
      }

      if (at !== undefined) {
        this.seek(at);
      }

      void this.resume();

      return;
    }

    const { queue, index } = queueFrom(list, track);

    this.stateStore.set({ queue, source });
    this.open(index, true, at);
  }

  private adopt(track: Track, list: Track[], source: string) {
    const index = list.findIndex((t) => t.id === track.id);

    if (index >= 0) {
      this.stateStore.set({ queue: list, index, source });
    }
  }

  toggle(track?: Track, list?: Track[], source?: string | null) {
    if (track && track.id !== this.track?.id) {
      return this.play(track, list, source);
    }

    if (this.isActive()) {
      this.pause();
    } else {
      void this.resume();
    }
  }

  isActive() {
    return this.state.status === "playing" || this.state.status === "loading";
  }

  async resume() {
    if (!this.track) {
      return;
    }

    const a = this.element();

    if (!a.getAttribute("src") || this.state.status === "error") {
      return this.open(this.state.index, true, this.time.current);
    }

    this.stateStore.set({ status: "loading" });
    await this.start();
  }

  pause() {
    this.wantsPlay = false;
    this.audio?.pause();
    this.stateStore.set({ status: "paused" });
  }

  seek(to: number) {
    if (!this.track) {
      return;
    }

    const max = this.time.duration || seconds(this.track);
    const t = Math.min(Math.max(0, to), Math.max(0, max - 0.25));

    this.element();
    this.seeker!.to(t);

    if (this.seeker!.target !== null && this.wantsPlay) {
      this.stateStore.set({ status: "loading" });
    }

    this.counter.jumpTo(t);
    this.timeStore.set({ current: t });
  }

  next() {
    if (!this.step(1)) {
      this.seek(0);
    }
  }

  /** Restarts the track first, like every player people already know. */
  previous() {
    if (this.time.current > 3 || !this.step(-1)) {
      this.seek(0);
    }
  }

  /** False when the queue ends there. */
  private step(direction: 1 | -1): boolean {
    const to = stepIndex(this.state, direction);

    if (to === null) {
      return false;
    }

    this.open(to, true);

    return true;
  }

  jump(index: number) {
    if (index === this.state.index) {
      void this.resume();
    } else {
      this.open(index, true);
    }
  }

  protected save() {
    this.lastSave = Date.now();

    if (this.remembers) {
      saveSession(this.state, this.time.current);
    }
  }
}
