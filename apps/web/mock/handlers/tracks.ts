import type { Track, TrackUpdate } from "@app/contract";

import { type Handlers, storeFile, trackAsked, trackToChange } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { HOST, html, slugify } from "../data/shared.ts";
import { Fail, missing } from "../errors.ts";
import { origin } from "../origin.ts";
import { piece } from "../pieces.ts";
import { db, findUser, newId } from "../state.ts";
import { canSee, newest, paged, showTrack } from "../views.ts";

export const tracksHandlers: Handlers = {
  uploadTrack: (c) => {
    const name = (c.query as { filename: string }).filename;

    if (/\.(txt|pdf|exe)$/i.test(name)) {
      throw new Fail(
        415,
        "unsupported_media_type",
        "That isn't an audio file this server can read.",
      );
    }

    const title = name.replace(/\.[^.]+$/, "");
    const u = c.me!;
    const base = slugify(title);
    let slug = base;

    for (let k = 2; db.tracks.some((t) => t.user.id === u.id && t.slug === slug); k++) {
      slug = `${base}-${k}`;
    }

    const bad = /broken/i.test(name);
    const at = new Date().toISOString();
    const t: Track = {
      id: newId(),
      slug,
      path: `${u.path}/${slug}`,
      title,
      description: "",
      descriptionHtml: "",
      user: publicUser(findUser(u.id)),
      artworkUrl: null,
      durationMs: null,
      waveform: null,
      streamUrl: null,
      downloadUrl: null,
      genre: null,
      tags: [],
      license: db.me.get(u.id)!.defaultLicense,
      visibility: "private",
      state: "processing",
      processingError: null,
      downloadable: false,
      isLocal: true,
      originDomain: HOST,
      originalUrl: null,
      counts: { plays: 0, likes: 0, reposts: 0, comments: 0 },
      viewer: null,
      publishedAt: null,
      createdAt: at,
    };

    db.tracks.unshift(t);
    setTimeout(() => {
      if (bad) {
        Object.assign(t, {
          state: "failed",
          processingError: "This file has no audio in it. Upload another version.",
        });
      } else {
        const p = piece(9);

        Object.assign(t, {
          state: "ready",
          durationMs: p.durationMs,
          waveform: p.peaks,
          streamUrl: `${origin}/media/audio/9.wav`,
        });
      }
    }, 2500);

    return showTrack(u)(t);
  },
  getTrack: (c) => showTrack(c.me)(trackAsked(c)),
  getUserTrack: (c) => {
    const u = findUser(c.params.ref!);
    const t = db.tracks.find((x) => x.user.id === u.id && x.slug === c.params.slug);

    if (!t || (t.visibility === "private" && t.user.id !== c.me?.id)) {
      throw missing("That track");
    }

    return showTrack(c.me)(t);
  },
  updateTrack: (c) => {
    const t = trackToChange(c);
    const b = c.body as TrackUpdate;

    if (b.slug && db.tracks.some((x) => x !== t && x.user.id === t.user.id && x.slug === b.slug)) {
      throw new Fail(409, "conflict", "You already have a track with that link.", {
        slug: "You already have a track with that link.",
      });
    }

    if (b.title && !t.publishedAt && !b.slug) {
      t.slug = slugify(b.title);
    }

    Object.assign(t, b);
    t.path = `${t.user.path}/${t.slug}`;
    t.descriptionHtml = t.description ? html(t.description) : "";

    if (t.visibility !== "private") {
      t.publishedAt ??= new Date().toISOString();
    }

    t.downloadUrl = t.downloadable ? t.streamUrl : null;

    return showTrack(c.me)(t);
  },
  deleteTrack: (c) => {
    const t = trackToChange(c);

    db.tracks = db.tracks.filter((x) => x !== t);
  },
  setTrackArtwork: (c) => {
    const t = trackToChange(c);

    t.artworkUrl = storeFile(c);

    return showTrack(c.me)(t);
  },
  deleteTrackArtwork: (c) => {
    const t = trackToChange(c);

    t.artworkUrl = null;

    return showTrack(c.me)(t);
  },
  recordPlay: (c) => {
    const t = trackAsked(c);

    t.counts.plays++;

    if (c.me) {
      db.history.set(c.me.id, [
        { id: t.id, at: new Date().toISOString() },
        ...(db.history.get(c.me.id) ?? []).filter((h) => h.id !== t.id),
      ]);
    }
  },
  listRelatedTracks: (c) => {
    const t = trackAsked(c);

    return {
      items: db.tracks
        .filter(
          (x) =>
            x.id !== t.id &&
            x.visibility === "public" &&
            x.state === "ready" &&
            (x.genre === t.genre || x.tags.some((g) => t.tags.includes(g))),
        )
        .slice(0, (c.query as { limit: number }).limit)
        .map(showTrack(c.me)),
    };
  },
  listUserTracks: (c) => {
    const u = findUser(c.params.ref!);

    return paged(
      db.tracks
        .filter((t) => t.user.id === u.id && canSee(c.me)(t))
        .sort(newest)
        .map(showTrack(c.me)),
      c.query,
    );
  },
};
