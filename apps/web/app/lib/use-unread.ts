import { useEffect, useState } from "react";

import { api } from "./api/client";
import { useMe } from "./session";

/** The number from the last page load, checked again now and then while the tab is in view. */
export function useUnread() {
  const me = useMe();
  const loaded = me?.unreadNotifications ?? 0;
  const [unread, setUnread] = useState(loaded);

  useEffect(() => setUnread(loaded), [me, loaded]);
  const id = me?.id;

  useEffect(() => {
    if (!id) {
      return;
    }

    let last = Date.now();
    const check = () => {
      if (document.hidden || Date.now() - last < 55_000) {
        return;
      }

      last = Date.now();
      api.getMe().then(
        (m) => setUnread(m.unreadNotifications),
        () => {},
      );
    };
    const timer = setInterval(check, 60_000);

    document.addEventListener("visibilitychange", check);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [id]);

  return unread;
}
