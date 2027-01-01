import { useEffect, useState } from "react";

import { api, type Playlist, type Track } from "~/lib/api/client";
import { useMe } from "~/lib/session";

type Ids = ReadonlySet<string>;

const withId = (ids: Ids, id: string, included: boolean): Ids => {
  const next = new Set(ids);

  if (included) {
    next.add(id);
  } else {
    next.delete(id);
  }

  return next;
};

/** The visitor's playlists, which of them hold the track, and a way to change that. */
export function usePlaylistsForTrack(track: Track) {
  const me = useMe();
  /** Null while they load. */
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null);
  const [error, setError] = useState<string>();
  /** Playlists that hold the track, when the list opened and now. */
  const [before, setBefore] = useState<Ids>(new Set());
  const [holding, setHolding] = useState<Ids>(new Set());
  /** Playlists whose change is still on its way to the server. */
  const [waiting, setWaiting] = useState<Ids>(new Set());

  useEffect(() => {
    if (!me) {
      return;
    }

    let live = true;

    Promise.all([
      api.listUserPlaylists({ params: { ref: me.handle }, query: { limit: 50 } }),
      api.listPlaylistsWithTrack({ params: { id: track.id } }),
    ]).then(
      ([mine, { playlistIds }]) => {
        if (!live) {
          return;
        }

        setBefore(new Set(playlistIds));
        setHolding(new Set(playlistIds));
        setPlaylists(mine.items);
      },
      (err: Error) => live && setError(err.message),
    );

    return () => {
      live = false;
    };
  }, [me, track.id]);

  const change = async ({ id }: Playlist, include: boolean) => {
    if (waiting.has(id)) {
      return;
    }

    setWaiting((ids) => withId(ids, id, true));
    setHolding((ids) => withId(ids, id, include));
    setError(undefined);

    try {
      const call = include ? api.addPlaylistTrack : api.removePlaylistTrack;

      await call({ params: { id, trackId: track.id } });
    } catch (err) {
      setHolding((ids) => withId(ids, id, !include));
      setError((err as Error).message);
    } finally {
      setWaiting((ids) => withId(ids, id, false));
    }
  };

  return {
    playlists,
    error,
    setError,
    change,
    isWaiting: (p: Playlist) => waiting.has(p.id),
    holdsTrack: (p: Playlist) => holding.has(p.id),
    /** The number of tracks including changes made here. */
    trackCount: (p: Playlist) =>
      p.trackCount + Number(holding.has(p.id)) - Number(before.has(p.id)),
  };
}
