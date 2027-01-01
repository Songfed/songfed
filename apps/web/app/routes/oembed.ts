import type { Client } from "~/lib/api/client";
import { anonymous, load } from "~/lib/api/server";
import { embedCode, embedPlaylist, embedTrack } from "~/lib/embed";
import { publicOrigin } from "~/lib/origin";

import type { Route } from "./+types/oembed";

const WIDTH = 640;

/** oEmbed (https://oembed.com): websites give the address of a page here and get the player for it. */
export async function loader({ request }: Route.LoaderArgs) {
  const query = new URL(request.url).searchParams;
  const origin = publicOrigin(request);
  const page = readPage(query.get("url"), origin);

  if (!page) {
    return answer({ error: "Not found" }, 404);
  }

  if ((query.get("format") ?? "json") !== "json") {
    return answer({ error: "Only format=json is supported" }, 501);
  }

  const { found, what, server } = await load(anonymous(request), async (api) => {
    const [{ name: server }, shown] = await Promise.all([api.getInstance(), find(api, page)]);

    return { server, ...shown };
  });
  const height = Math.min(what.height, atMost(query.get("maxheight")));

  return answer({
    version: "1.0",
    type: "rich",
    title: found.title,
    author_name: found.user.displayName,
    author_url: origin + found.user.path,
    provider_name: server,
    provider_url: origin,
    cache_age: 3600,
    width: Math.min(WIDTH, atMost(query.get("maxwidth"))),
    height,
    html: embedCode(origin, { ...what, height }),
  });
}

async function find(api: Client, { playlist, ...params }: Page) {
  if (playlist) {
    const found = await api.getUserPlaylist({ params });

    return { found, what: embedPlaylist(found) };
  }

  const found = await api.getUserTrack({ params });

  return { found, what: embedTrack(found) };
}

interface Page {
  ref: string;
  slug: string;
  playlist: boolean;
}

/** `https://this.server/@alice/night-drive` or `/@alice/sets/favourites`, and nothing else. */
function readPage(address: string | null, origin: string): Page | null {
  try {
    const { host, pathname } = new URL(address ?? "");
    const [, ref, sets, slug] = /^\/@([^/]+)\/(sets\/)?([^/]+)\/?$/.exec(pathname) ?? [];

    if (host !== new URL(origin).host || !ref || !slug) {
      return null;
    }

    return {
      ref: decodeURIComponent(ref).toLowerCase(),
      slug: decodeURIComponent(slug),
      playlist: !!sets,
    };
  } catch {
    return null;
  }
}

const atMost = (value: string | null) => {
  const n = Math.floor(Number(value));

  return n > 0 ? n : Infinity;
};

const answer = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "cache-control": status === 200 ? "public, max-age=300" : "no-store",
      // Editors ask from the browser.
      "access-control-allow-origin": "*",
    },
  });
