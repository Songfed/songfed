import type { License, Track } from "@app/contract";

import { publicUser, users } from "./people.ts";
import { HOST, html, iso, slugify, uid } from "./shared.ts";
import { trackRows } from "./track-rows.ts";

export const art = trackRows.map((t) => t[2]);
export const sound = trackRows.map((t) => [t[3], t[4]] as const);

export function seedTracks(peaks: (i: number) => number[], origin: string): Track[] {
  return trackRows.map(
    ([u, title, , , secs, genre, tags, description, plays, likes, reposts, hours], i) => {
      const user = users[u]!;
      const slug = slugify(title);

      return {
        id: uid(2, i + 1),
        slug,
        path: `${user.path}/${slug}`,
        title,
        description,
        descriptionHtml: description ? html(description) : "",
        user: publicUser(user), // Many people upload without artwork, so a third of these have none either.
        artworkUrl: i % 3 === 1 ? null : `/media/art/${i}.svg`,
        // One remote track without a waveform, because other servers do not have to send one.
        durationMs: secs * 1000,
        waveform: i === 11 ? null : peaks(i),
        streamUrl: `${origin}/media/audio/${i}.wav`,
        downloadUrl: i % 4 === 0 ? `${origin}/media/audio/${i}.wav` : null,
        genre,
        tags,
        license: (["cc-by", "all-rights-reserved", "cc-by-nc-sa", "cc0"] as License[])[i % 4]!,
        visibility: "public",
        state: "ready",
        processingError: null,
        downloadable: i % 4 === 0,
        isLocal: user.isLocal,
        originDomain: user.domain ?? HOST,
        originalUrl: user.domain ? `https://${user.domain}/@${user.username}/${slug}` : null,
        counts: {
          plays: user.isLocal ? plays : Math.floor(plays / 40),
          likes,
          reposts,
          comments: 0,
        },
        viewer: null,
        publishedAt: iso(hours),
        createdAt: iso(hours + 1),
      };
    },
  );
}
