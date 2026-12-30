import { publicOrigin } from "~/lib/origin";

import type { Route } from "./+types/robots";

export const loader = ({ request }: Route.LoaderArgs) =>
  new Response(
    [
      "User-agent: *",
      ...[
        "/api/",
        "/ap/",
        "/feed",
        "/library",
        "/settings",
        "/admin",
        "/stats",
        "/notifications",
        "/moderation",
        "/upload",
        "/search",
      ].map((p) => `Disallow: ${p}`),
      "",
      `Sitemap: ${publicOrigin(request)}/sitemap.xml`,
      "",
    ].join("\n"),
    {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    },
  );
