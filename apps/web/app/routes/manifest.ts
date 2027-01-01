import brand from "@app/brand";

import { load } from "~/lib/api/server";

import type { Route } from "./+types/manifest";

export async function loader({ request }: Route.LoaderArgs) {
  const i = await load(new Request(request.url), (a) => a.getInstance());

  return Response.json(
    {
      name: i.name,
      short_name: i.name,
      description: i.description || brand.description,
      start_url: "/",
      display: "standalone",
      background_color: "#111010",
      theme_color: "#111010",
      icons: i.logoUrl
        ? [{ src: i.logoUrl, sizes: "512x512", type: "image/png" }]
        : [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
          ],
    },
    {
      headers: {
        "content-type": "application/manifest+json",
        "cache-control": "public, max-age=3600",
      },
    },
  );
}
