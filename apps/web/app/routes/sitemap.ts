import type { Track } from "@app/contract";

import type { createApi } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { tagPath, when } from "~/lib/format";
import { publicOrigin } from "~/lib/origin";

import type { Route } from "./+types/sitemap";

const MAX_PAGES = 40;
const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** This server's own public tracks and artists. Remote ones belong in their home server's sitemap. */
export async function loader({ request }: Route.LoaderArgs) {
  const origin = publicOrigin(request);
  // Signed out on purpose: the result is cached for everyone.
  const anonymous = new Request(request.url);
  const tracks = await load(anonymous, async (api: ReturnType<typeof createApi>) => {
    const all: Track[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await api.listLatestTracks({ query: { scope: "local", limit: 50, cursor } });
      all.push(...page.items);
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    return all;
  });
  const urls = new Map<string, string | null>([["/", null]]);
  for (const t of tracks) {
    urls.set(t.path, when(t));
    if (!urls.has(t.user.path)) urls.set(t.user.path, when(t));
    for (const tag of t.tags) if (!urls.has(tagPath(tag))) urls.set(tagPath(tag), null);
  }
  const body = [...urls]
    .map(
      ([path, at]) =>
        `<url><loc>${xml(encodeURI(decodeURI(origin + path)))}</loc>${at ? `<lastmod>${at.slice(0, 10)}</lastmod>` : ""}</url>`,
    )
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    },
  );
}
