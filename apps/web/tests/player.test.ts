import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Track } from "~/lib/api/client";
import { Player } from "~/lib/player/player";

/** The parts of an audio element the player uses, driven by hand. */
class FakeAudio extends EventTarget {
  currentTime = 0;
  duration = 100;
  volume = 1;
  muted = false;
  ended = false;
  readyState = 0;
  preload = "";
  buffered = { length: 0, end: () => 0 };
  attrs: Record<string, string> = {};
  blocked = false;
  set src(v: string) {
    this.attrs.src = v;
    this.readyState = 0;
    this.currentTime = 0;
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k: string) {
    delete this.attrs[k];
  }
  load() {}
  async play() {
    if (this.blocked) {
      throw new DOMException("no", "NotAllowedError");
    }

    this.readyState = 4;
    this.fire("loadedmetadata");
    this.fire("playing");
  }
  pause() {
    this.fire("pause");
  }
  fire(t: string) {
    this.dispatchEvent(new Event(t));
  }
  /** Plays on in quarter seconds, like a browser does. */
  listen(s: number) {
    for (let i = 0; i < s * 4; i++) {
      this.currentTime += 0.25;
      this.fire("timeupdate");
    }
  }
}

const track = (id: string, more: Partial<Track> = {}) =>
  ({
    id,
    title: id,
    state: "ready",
    streamUrl: `/media/${id}`,
    durationMs: 100_000,
    artworkUrl: null,
    path: `/@a/${id}`,
    user: { displayName: "A", domain: null },
    ...more,
  }) as Track;
const list = [track("a"), track("b"), track("c")];
const settle = () => new Promise((r) => setTimeout(r, 0));

let audio: FakeAudio;
let played: string[];
let p: Player;

beforeEach(() => {
  localStorage.clear();
  audio = new FakeAudio();
  played = [];
  p = new Player(
    () => audio as unknown as HTMLAudioElement,
    (id) => void played.push(id),
  );
});

describe("queue", () => {
  it("follows the list a track was started from", async () => {
    p.play(list[1]!, list, "/feed");
    await settle();
    expect(p.state).toMatchObject({ index: 1, status: "playing", source: "/feed" });
    p.next();
    expect(p.track?.id).toBe("c");
    p.previous();
    expect(p.track?.id).toBe("b");
  });
  it("leaves out tracks that cannot play", () => {
    p.play(list[0]!, [list[0]!, track("x", { state: "processing" }), list[2]!]);
    expect(p.state.queue.map((t) => t.id)).toEqual(["a", "c"]);
  });
  it("restarts before going back", async () => {
    p.play(list[1]!, list);
    await settle();
    audio.listen(5);
    p.previous();
    expect(p.track?.id).toBe("b");
    expect(p.time.current).toBe(0);
    p.previous();
    expect(p.track?.id).toBe("a");
  });
  it("moves on at the end and stops after the last one", async () => {
    p.play(list[1]!, list);
    await settle();
    audio.fire("ended");
    await settle();
    expect(p.track?.id).toBe("c");
    audio.fire("ended");
    expect(p.state).toMatchObject({ index: 2, status: "paused" });
  });
  it("repeats one or all", async () => {
    p.play(list[2]!, list);
    await settle();
    p.cycleRepeat();
    audio.fire("ended");
    await settle();
    expect(p.track?.id).toBe("a");
    p.cycleRepeat();
    audio.listen(6);
    audio.fire("ended");
    await settle();
    expect(p.track?.id).toBe("a");
    expect(p.state.status).toBe("playing");
  });
  it("keeps the current track when others are removed or added", () => {
    p.play(list[1]!, list);
    p.remove(0);
    expect(p.track?.id).toBe("b");
    p.remove(p.state.index);
    expect(p.track?.id).toBe("b");
    p.playNext(track("n"));
    expect(p.state.queue.map((t) => t.id)).toEqual(["b", "n", "c"]);
    p.clearUpcoming();
    expect(p.state.queue).toHaveLength(1);
  });
  it("adds a list to the end, without what already waits there", () => {
    expect(p.enqueue([list[0]!, list[1]!])).toBe(2);
    expect(p.track?.id).toBe("a");
    expect(p.enqueue([...list, track("x", { state: "processing" })])).toBe(1);
    expect(p.state.queue.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(p.enqueue(list)).toBe(0);
  });
  it("adopts a new list without restarting the same track", async () => {
    p.play(list[0]!, [list[0]!], "/one");
    await settle();
    audio.listen(3);
    p.play(list[0]!, list, "/two");
    await settle();
    expect(p.state.queue).toHaveLength(3);
    expect(audio.currentTime).toBe(3);
  });
});

describe("play counting", () => {
  it("counts once after five seconds heard", async () => {
    p.play(list[0]!);
    await settle();
    audio.listen(4.5);
    expect(played).toEqual([]);
    audio.listen(1);
    expect(played).toEqual(["a"]);
    audio.listen(20);
    expect(played).toEqual(["a"]);
  });
  it("does not count seeking", async () => {
    p.play(list[0]!);
    await settle();
    p.seek(60);
    audio.fire("timeupdate");
    audio.listen(1);
    expect(played).toEqual([]);
  });
});

describe("files whose length the browser finds out while loading", () => {
  /** Firefox with a file from PeerTube. */
  const grow = (to: number) => {
    audio.duration = to;
    audio.fire("durationchange");
  };

  beforeEach(async () => {
    audio.duration = 11;
    p.play(list[0]!, list);
    await settle();
  });

  it("shows the length the server knows until the browser has it", () => {
    expect(p.time.duration).toBe(100);
    grow(40);
    expect(p.time.duration).toBe(100);
    grow(100.4);
    expect(p.time.duration).toBe(100.4);
  });
  it("waits in silence for a moment that isn't loaded, then plays from there", () => {
    p.seek(60);
    expect(audio).toMatchObject({ currentTime: 10, muted: true });
    audio.fire("playing");
    audio.listen(1);
    expect(p.time.current).toBe(60);
    expect(p.state.status).toBe("loading");
    grow(40);
    expect(audio).toMatchObject({ currentTime: 39, muted: true });
    grow(61);
    expect(audio).toMatchObject({ currentTime: 60, muted: false });
    audio.fire("playing");
    expect(p.state.status).toBe("playing");
  });
  it("starts another track at its own beginning, with sound", async () => {
    p.seek(60);
    p.next();
    await settle();
    expect(p.track?.id).toBe("b");
    expect(audio).toMatchObject({ currentTime: 0, muted: false });
  });
  it("stops waiting when the file turns out to be shorter", () => {
    vi.useFakeTimers();
    p.seek(60);
    grow(40);
    vi.advanceTimersByTime(9000);
    vi.useRealTimers();
    expect(audio).toMatchObject({ currentTime: 39, muted: false });
    audio.listen(0.5);
    expect(p.time.current).toBe(39.5);
  });
});

describe("failures", () => {
  it("waits quietly when the browser blocks autoplay", async () => {
    audio.blocked = true;
    p.play(list[0]!);
    await settle();
    expect(p.state).toMatchObject({ status: "paused", error: null });
  });
  it("names the server that failed, then retries from the same moment", async () => {
    p.play(track("r", { user: { displayName: "R", domain: "far.example" } as never }));
    await settle();
    audio.listen(8);
    audio.fire("error");
    expect(p.state).toMatchObject({ status: "error" });
    expect(p.state.error).toContain("far.example");
    p.toggle();
    await settle();
    expect(p.state.status).toBe("playing");
    expect(audio.currentTime).toBe(8);
  });
  it("does not try a track without audio", () => {
    p.play(track("z", { streamUrl: null }));
    expect(p.state.status).toBe("error");
  });
});

describe("memory", () => {
  it("comes back paused where it stopped", async () => {
    p.play(list[1]!, list, "/feed");
    await settle();
    audio.listen(12);
    p.pause();
    const again = new Player(
      () => audio as unknown as HTMLAudioElement,
      () => {},
    );

    again.restore();
    expect(again.track?.id).toBe("b");
    expect(again.state.status).toBe("paused");
    expect(again.time.current).toBe(12);
    await again.resume();
    expect(audio.currentTime).toBe(12);
  });
  it("survives damaged or blocked storage", () => {
    localStorage.setItem("player", "{nope");
    expect(() => p.restore()).not.toThrow();
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(() => p.play(list[0]!)).not.toThrow();
    spy.mockRestore();
  });
  it("forgets everything on reset but keeps the volume", async () => {
    p.play(list[0]!);
    await settle();
    p.volume(0.3);
    p.reset();
    expect(p.track).toBeNull();
    expect(p.state.volume).toBe(0.3);
    expect(localStorage.getItem("player")).toBeNull();
  });
});

describe("seek and volume", () => {
  it("stays inside the track", async () => {
    p.play(list[0]!);
    await settle();
    p.seek(-5);
    expect(p.time.current).toBe(0);
    p.seek(500);
    expect(p.time.current).toBeLessThan(100);
  });
  it("unmutes to something audible", () => {
    p.volume(0);
    expect(p.state.muted).toBe(true);
    p.mute();
    expect(p.state).toMatchObject({ muted: false, volume: 0.5 });
  });
  it("waits at the moment of a link, with the volume of last time", async () => {
    p.volume(0.3);
    const next = new Player(
      () => audio as unknown as HTMLAudioElement,
      () => {},
    );

    next.cue(track("b"), list, "/b", 18);
    expect(next.track?.id).toBe("b");
    expect(next.time.current).toBe(18);
    expect(next.state).toMatchObject({ status: "paused", volume: 0.3, source: "/b" });
    await next.resume();
    expect(audio.currentTime).toBe(18);
  });
});
