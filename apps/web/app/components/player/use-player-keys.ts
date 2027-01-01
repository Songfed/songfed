import { useEffect } from "react";

import { player } from "~/lib/player/store";
import { openShortcuts, singleKeys } from "~/lib/shortcuts";
import { stepPost } from "~/lib/step-post";

/** Seconds that the arrow keys move. */
const SKIP = 5;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

const likeCurrent = () => document.querySelector<HTMLElement>("[data-like-now]")?.click();

/** Letters work alone, so people can turn them off. Returns false when the key did nothing. */
function pressLetter(key: string): boolean {
  if (key === "j") {
    return stepPost(1);
  }

  if (key === "k") {
    return stepPost(-1);
  }

  if (!player.track) {
    return false;
  }

  if (key === "m") {
    player.mute();
  } else if (key === "l") {
    likeCurrent();
  } else {
    return false;
  }

  return true;
}

/** `onControl`: space and arrows keep their normal meaning on a focused button, link or slider. */
function pressPlayerKey(key: string, shift: boolean, onControl: boolean): boolean {
  if (!player.track) {
    return false;
  }

  if (shift && key === "ArrowRight") {
    player.next();
  } else if (shift && key === "ArrowLeft") {
    player.previous();
  } else if (onControl) {
    return false;
  } else if (key === " ") {
    player.toggle();
  } else if (key === "ArrowRight") {
    player.seek(player.time.current + SKIP);
  } else if (key === "ArrowLeft") {
    player.seek(player.time.current - SKIP);
  } else {
    return false;
  }

  return true;
}

function press(e: KeyboardEvent): boolean {
  if (e.key === "?") {
    openShortcuts();

    return true;
  }

  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

  if (singleKeys() && pressLetter(key)) {
    return true;
  }

  const onControl = !!(e.target as HTMLElement).closest?.("button, a, [role=slider], summary");

  return pressPlayerKey(key, e.shiftKey, onControl);
}

/** Keyboard shortcuts that work on every page. */
export function usePlayerKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) {
        return;
      }

      if (document.querySelector("dialog[open], [popover]:popover-open")) {
        return;
      }

      if (press(e)) {
        e.preventDefault();
      }
    };

    addEventListener("keydown", onKey);

    return () => removeEventListener("keydown", onKey);
  }, []);
}
