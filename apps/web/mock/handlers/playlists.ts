import type { PlaylistDetail } from "@app/contract";

import { type Context, type Handlers, storeFile } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { slugify } from "../data/shared.ts";
import { Fail, missing } from "../errors.ts";
import { db, findUser, getOrMake, newId } from "../state.ts";
import { paged, showPlaylist } from "../views.ts";

/** Only the owner may change a playlist. */
const playlistToChange = (c: Context) => {
  const p = db.playlists.find((x) => x.id === c.params.id);

  if (!p) {
    throw missing("That playlist");
  }

  if (p.user.id !== c.me!.id) {
    throw new Fail(403, "forbidden", "Only the owner can do that.");
  }

  return p;
};

const likePlaylist = (c: Context, on: boolean) => {
  const p = db.playlists.find((x) => x.id === c.params.id);

  if (!p || (p.visibility === "private" && p.user.id !== c.me!.id)) {
    throw missing("That playlist");
  }

  const s = getOrMake(db.setLikes, c.me!.id, () => new Set<string>());

  if (on) {
    s.add(p.id);
  } else {
    s.delete(p.id);
  }

  return showPlaylist(c.me)(p);
};

const setTracks = (p: PlaylistDetail, ids: string[]) => {
  p.tracks = ids.map((i) => db.tracks.find((t) => t.id === i)).filter((t) => !!t);
  p.updatedAt = new Date().toISOString();
};

export const playlistsHandlers: Handlers = {
  createPlaylist: (c) => {
    const b = c.body as {
      title: string;
      description: string;
      kind: PlaylistDetail["kind"];
      visibility: PlaylistDetail["visibility"];
      trackIds: string[];
    };
    const u = c.me!;
    const slug = slugify(b.title);
    const at = new Date().toISOString();
    const p: PlaylistDetail = {
      id: newId(),
      slug,
      path: `${u.path}/sets/${slug}`,
      title: b.title,
      description: b.description,
      kind: b.kind,
      visibility: b.visibility,
      user: publicUser(findUser(u.id)),
      artworkUrl: null,
      covers: [],
      likes: 0,
      viewer: null,
      trackCount: 0,
      durationMs: 0,
      createdAt: at,
      updatedAt: at,
      tracks: [],
    };

    setTracks(p, b.trackIds);
    db.playlists.unshift(p);

    return showPlaylist(c.me)(p);
  },
  getPlaylist: (c) => {
    const p = db.playlists.find((x) => x.id === c.params.id);

    if (!p || (p.visibility === "private" && p.user.id !== c.me?.id)) {
      throw missing("That playlist");
    }

    return showPlaylist(c.me)(p);
  },
  getUserPlaylist: (c) => {
    const u = findUser(c.params.ref!);
    const p = db.playlists.find((x) => x.user.id === u.id && x.slug === c.params.slug);

    if (!p || (p.visibility === "private" && u.id !== c.me?.id)) {
      throw missing("That playlist");
    }

    return showPlaylist(c.me)(p);
  },
  listUserPlaylists: (c) => {
    const u = findUser(c.params.ref!);

    return paged(
      db.playlists
        .filter((p) => p.user.id === u.id && (p.visibility === "public" || u.id === c.me?.id))
        .map(showPlaylist(c.me)),
      c.query,
    );
  },
  updatePlaylist: (c) => {
    const p = playlistToChange(c);

    Object.assign(p, c.body);

    return showPlaylist(c.me)(p);
  },
  deletePlaylist: (c) => {
    const p = playlistToChange(c);

    db.playlists = db.playlists.filter((x) => x !== p);
  },
  setPlaylistTracks: (c) => {
    const p = playlistToChange(c);

    setTracks(p, (c.body as { trackIds: string[] }).trackIds);

    return showPlaylist(c.me)(p);
  },
  addPlaylistTrack: (c) => {
    const p = playlistToChange(c);

    setTracks(p, [...new Set([...p.tracks.map((t) => t.id), c.params.trackId!])]);

    return showPlaylist(c.me)(p);
  },
  removePlaylistTrack: (c) => {
    const p = playlistToChange(c);

    setTracks(
      p,
      p.tracks.map((t) => t.id).filter((i) => i !== c.params.trackId),
    );

    return showPlaylist(c.me)(p);
  },
  setPlaylistArtwork: (c) => {
    const p = playlistToChange(c);

    p.artworkUrl = storeFile(c);

    return showPlaylist(c.me)(p);
  },
  likePlaylist: (c) => likePlaylist(c, true),
  unlikePlaylist: (c) => likePlaylist(c, false),
  listLikedPlaylists: (c) =>
    paged(
      db.playlists
        .filter(
          (p) =>
            db.setLikes.get(c.me!.id)?.has(p.id) &&
            (p.visibility !== "private" || p.user.id === c.me!.id),
        )
        .map(showPlaylist(c.me)),
      c.query,
    ),
  listPlaylistsWithTrack: (c) => ({
    playlistIds: db.playlists
      .filter((p) => p.user.id === c.me!.id && p.tracks.some((t) => t.id === c.params.id))
      .map((p) => p.id),
  }),
};
