import { useEffect } from "react";

import { player } from "./store";

/** While this is on the page, a player that starts in another frame or tab stops this one, and the other way round. */
export function useOneAtATime() {
  useEffect(() => {
    let channel: BroadcastChannel;

    try {
      channel = new BroadcastChannel("embedded-players");
    } catch {
      return; // Browsers can refuse it inside other websites.
    }

    let wasActive = player.isActive();
    const stopWatching = player.subscribe(() => {
      const active = player.isActive();

      if (active && !wasActive) {
        channel.postMessage("started");
      }

      wasActive = active;
    });

    channel.onmessage = () => {
      if (player.isActive()) {
        player.pause();
      }
    };

    return () => {
      stopWatching();
      channel.close();
    };
  }, []);
}
