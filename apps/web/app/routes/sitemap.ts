import type { Track } from "@app/contract";

import type { createApi } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { tagPath, when } from "~/lib/format";
import { publicOrigin } from "~/lib/origin";

import type { Route } from "./+types/sitemap";

const MAX_PAGES = 40;
const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Reads up to 2000 tracks, so one answer serves everybody for a while. */
const KEEP_MS = 10 * 60_000;
let kept: { origin: string; until: number; body: Promise<string> } | undefined;

export async function loader({ request }: Route.LoaderArgs) {
  const origin = publicOrigin(request);

  if (!kept || kept.origin !== origin || Date.now() > kept.until) {
    const body = write(request, origin);

    kept = { origin, until: Date.now() + KEEP_MS, body };
    body.catch(() => (kept = undefined));
  }

  return new Response(await kept.body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

/** This server's own public tracks and artists. Remote ones belong in their home server's sitemap. */
async function write(request: Request, origin: string) {
  // Signed out on purpose: the result is cached for everyone.
  const anonymous = new Request(request.url);
  const tracks = await load(anonymous, async (api: ReturnType<typeof createApi>) => {
    const all: Track[] = [];
    let cursor: string | undefined;

    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await api.listLatestTracks({ query: { scope: "local", limit: 50, cursor } });

      all.push(...page.items);

      if (!page.nextCursor) {
        break;
      }

      cursor = page.nextCursor;
    }

    return all;
  });
  const urls = new Map<string, string | null>([["/", null]]);

  for (const t of tracks) {
    urls.set(t.path, when(t));

    if (!urls.has(t.user.path)) {
      urls.set(t.user.path, when(t));
    }

    for (const tag of t.tags) {
      if (!urls.has(tagPath(tag))) {
        urls.set(tagPath(tag), null);
      }
    }
  }

  const body = [...urls]
    .map(
      ([path, at]) =>
        `<url><loc>${xml(encodeURI(decodeURI(origin + path)))}</loc>${at ? `<lastmod>${at.slice(0, 10)}</lastmod>` : ""}</url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
