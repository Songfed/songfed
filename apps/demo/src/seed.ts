import { type Client, createClient, type Track, type TrackUpdate } from "@app/contract";

import { type Recipe, render } from "./synth/index.ts";

export const PASSWORD = "demo-password";
type Song = {
  title: string;
  recipe: Recipe;
  details: Partial<TrackUpdate>;
};

type Artist = {
  username: string;
  name: string;
  bio: string;
  location: string;
  songs: Song[];
};

const song = (
  title: string,
  style: Recipe["style"],
  bpm: number,
  root: number,
  seconds: number,
  seed: number,
  details: Partial<TrackUpdate>,
): Song => ({
  title,
  recipe: { style, bpm, root, seconds, seed },
  details: { license: "cc0", visibility: "public", ...details },
});

/** Invented people. The music is made by synth.ts. No pictures: the demo shows the placeholders new accounts get. */
export const HERE: Artist[] = [
  {
    username: "demo",
    name: "Demo Listener",
    bio: "The account to look around with. It is also an admin.",
    location: "Localhost",
    songs: [
      song("First Upload", "lofi", 82, 57, 48, 11, {
        genre: "Lo-fi",
        tags: ["lofi", "sketch"],
        description: "A sketch from the first evening with a new keyboard.",
      }),
    ],
  },
  {
    username: "mara_vey",
    name: "Mara Vey",
    bio: "House and slow disco from a small room with a big window.\n\nNew music most Fridays.",
    location: "Lisbon",
    songs: [
      song("Harbour Lights", "house", 122, 53, 76, 21, {
        genre: "House",
        tags: ["house", "deep", "summer"],
        description: "Made for the ferry home.",
        downloadable: true,
      }),
      song("Second Window", "house", 118, 50, 64, 22, {
        genre: "House",
        tags: ["house", "disco"],
        description: "Slower than it wants to be.",
      }),
      song("Paper Lantern", "lofi", 76, 55, 52, 23, {
        genre: "Downtempo",
        tags: ["downtempo", "lofi"],
      }),
    ],
  },
  {
    username: "fieldnotes",
    name: "Field Notes",
    bio: "Long tones, tape hiss and weather.",
    location: "Tromsø",
    songs: [
      song("Fog Over the Sound", "ambient", 60, 48, 90, 31, {
        genre: "Ambient",
        tags: ["ambient", "drone"],
        description: "One take, no edits.",
        license: "cc-by",
      }),
      song("Low Tide", "ambient", 54, 45, 72, 32, {
        genre: "Ambient",
        tags: ["ambient", "sleep"],
        license: "cc-by",
      }),
    ],
  },
  {
    username: "kilnhaus",
    name: "Kilnhaus",
    bio: "Warehouse techno, fired twice.",
    location: "Leipzig",
    songs: [
      song("Pressure Valve", "techno", 134, 41, 80, 41, {
        genre: "Techno",
        tags: ["techno", "warehouse"],
        description: "Best with the lights off.",
      }),
      song("Slag", "techno", 138, 43, 60, 42, {
        genre: "Techno",
        tags: ["techno", "acid"],
      }),
    ],
  },
];

export const THERE: Artist[] = [
  {
    username: "nocturne",
    name: "Nocturne FM",
    bio: "Night radio from another server. Follow from anywhere.",
    location: "Another server",
    songs: [
      song("After the Last Train", "lofi", 84, 52, 62, 51, {
        genre: "Lo-fi",
        tags: ["lofi", "night"],
        description: "This track lives on a second server and reached you over ActivityPub.",
      }),
      song("Neon Rain", "house", 124, 54, 70, 52, {
        genre: "House",
        tags: ["house", "night"],
        description: "Also from the second server.",
      }),
    ],
  },
];

const blob = (data: Buffer, type: string) => new Blob([new Uint8Array(data)], { type });

/** A client with its own cookie, like a browser. */
function connect(origin: string): Client {
  let cookie = "";

  return createClient({
    baseUrl: origin,
    fetch: async (url, init) => {
      const response = await fetch(url, {
        ...init,
        headers: { ...(init?.headers as Record<string, string>), cookie },
      });

      for (const set of response.headers.getSetCookie()) {
        cookie = set.split(";")[0] ?? "";
      }

      return response;
    },
  });
}

export async function until<T>(
  ask: () => Promise<T | false | null | undefined>,
  seconds = 90,
): Promise<T> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    const value = await ask().catch(() => null);

    if (value) {
      return value;
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  throw new Error("The demo content took too long to load");
}

async function addArtist(origin: string, artist: Artist) {
  const api = connect(origin);

  await api.register({
    body: {
      username: artist.username,
      email: `${artist.username}@demo.example`,
      password: PASSWORD,
      displayName: artist.name,
    },
  });
  await api.updateMe({ body: { bio: artist.bio, location: artist.location } });
  const tracks: Track[] = [];

  for (const { title, recipe, details } of artist.songs) {
    const { id } = await api.uploadTrack({
      query: { filename: `${title}.wav` },
      file: blob(render(recipe), "audio/wav"),
    });

    await api.updateTrack({ params: { id }, body: { title, slug: undefined, ...details } });
    tracks.push(
      await until(async () => {
        const track = await api.getTrack({ params: { id } });

        return track.state === "ready" && track;
      }),
    );
  }

  return { api, tracks };
}

/** Fills two empty servers. */
export async function seed(here: string, there: string | null, log: (line: string) => void) {
  log("Adding demo content (about a minute, only the first time)");
  const people: Record<string, Awaited<ReturnType<typeof addArtist>>> = {};

  for (const artist of HERE) {
    people[artist.username] = await addArtist(here, artist);
  }

  for (const artist of there ? THERE : []) {
    people[artist.username] = await addArtist(there ?? "", artist);
  }

  const { demo, mara_vey: mara, fieldnotes, kilnhaus, nocturne } = people;

  if (!demo || !mara || !fieldnotes || !kilnhaus) {
    throw new Error("missing people");
  }

  for (const ref of ["mara_vey", "fieldnotes", "kilnhaus"]) {
    await demo.api.follow({ params: { ref } });
  }

  for (const person of [mara, fieldnotes, kilnhaus]) {
    await person.api.follow({ params: { ref: "demo" } });
  }

  await kilnhaus.api.follow({ params: { ref: "mara_vey" } });

  const [harbour, second] = mara.tracks;
  const [fog, tide] = fieldnotes.tracks;
  const [pressure] = kilnhaus.tracks;
  const [first] = demo.tracks;

  if (!harbour || !second || !fog || !tide || !pressure || !first) {
    throw new Error("missing tracks");
  }

  const comment = (
    who: typeof demo,
    track: Track,
    text: string,
    seconds: number | null,
    parentId: string | null = null,
  ) =>
    who.api.createComment({
      params: { id: track.id },
      body: { text, timestampMs: seconds === null ? null : seconds * 1000, parentId },
    });
  const question = await comment(kilnhaus, harbour, "That bass coming in here. What is it?", 12);

  await comment(mara, harbour, "Two sine waves and a lot of patience.", null, question.id);
  await comment(fieldnotes, harbour, "Played this three times on the bus.", 41);
  await comment(mara, fog, "I can hear the cold.", 25);
  await comment(mara, first, "Lovely start. Keep the hiss.", 8);
  await comment(demo, pressure, "My neighbours have opinions about this part.", 33);

  for (const [who, tracks] of [
    [demo, [harbour, fog]],
    [fieldnotes, [harbour, first]],
    [kilnhaus, [harbour, second, first]],
    [mara, [fog, pressure]],
  ] as const) {
    for (const track of tracks) {
      await who.api.like({ params: { id: track.id } });
    }
  }

  await fieldnotes.api.repost({ params: { id: harbour.id } });
  await mara.api.repost({ params: { id: tide.id } });
  await demo.api.createPlaylist({
    body: {
      title: "Late Work",
      description: "For the last two hours of the day.",
      kind: "playlist",
      visibility: "public",
      trackIds: [fog.id, harbour.id, first.id, tide.id],
    },
  });

  if (there && nocturne) {
    log("Connecting the two servers over ActivityPub");
    const remote = `nocturne@${new URL(there).host}`;

    await demo.api.resolve({ query: { q: `@${remote}` } });
    await demo.api.follow({ params: { ref: remote } });
    const copy = await until(async () => {
      const { items } = await demo.api.listUserTracks({ params: { ref: remote } });

      return items.length === 2 && items[0];
    });

    await demo.api.like({ params: { id: copy.id } });
    await comment(demo, copy, "Hello from the other server!", 5);
    await nocturne.api.resolve({ query: { q: `@mara_vey@${new URL(here).host}` } });
    await nocturne.api.follow({ params: { ref: `mara_vey@${new URL(here).host}` } });
  }
}
