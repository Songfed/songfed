import { api, type Track, type TrackUpdate } from "./api/client";

export async function saveTrack(
  id: string,
  details: TrackUpdate,
  artwork: File | null | undefined,
): Promise<Track> {
  // Artwork first: publishing announces the track to followers, and the picture should travel with it.
  if (artwork) {
    await api.setTrackArtwork({ params: { id }, file: artwork });
  } else if (artwork === null) {
    await api.deleteTrackArtwork({ params: { id } });
  }

  return api.updateTrack({ params: { id }, body: details });
}
