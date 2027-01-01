import brand from "@app/brand";

import { load } from "~/lib/api/server";
import { publicOrigin } from "~/lib/origin";

import type { Route } from "./+types/llms";

export async function loader({ request }: Route.LoaderArgs) {
  const o = publicOrigin(request);
  const i = await load(new Request(request.url), (a) => a.getInstance());
  const text = `# ${i.name}

> ${i.description || brand.description}

${i.name} is a server running ${brand.name}, open source audio sharing software. People publish tracks, comment at a moment in the waveform, repost and follow. It speaks ActivityPub, so accounts on other servers can follow and reply.

## Pages

- Profile: ${o}/@{username}
- Track: ${o}/@{username}/{track}, with schema.org MusicRecording data in the page
- Playlist: ${o}/@{username}/sets/{playlist}
- Tag: ${o}/tags/{tag}

## Data

- [API description](${o}/api/openapi.json): OpenAPI 3.1. Public reads need no account.
- [Newest tracks](${o}/api/v1/tracks/latest?scope=local)
- RSS with audio: ${o}/@{username}/feed.xml and ${o}/@{username}/sets/{playlist}/feed.xml
- Player for other websites: oEmbed at ${o}/oembed?url={page address}
- [Sitemap](${o}/sitemap.xml)
- ActivityPub: request a profile or track address with \`Accept: application/activity+json\`
- WebFinger: ${o}/.well-known/webfinger?resource=acct:{username}@${i.domain}

Each track states its own license. "All rights reserved" means ask the artist before reuse.
`;

  return new Response(text, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
