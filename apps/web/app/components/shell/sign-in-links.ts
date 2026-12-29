import type { Intent } from "~/lib/social";

export const toFeed = {
  to: "/login?next=/feed",
  state: { intent: { to: "feed" } satisfies Intent },
};

export const toLibrary = {
  to: "/login?next=/library",
  state: { intent: { to: "library" } satisfies Intent },
};
