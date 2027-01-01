import { useEffect, useRef, useState } from "react";

import { api, type Instance, type Track, uploadAudio } from "~/lib/api/client";
import { toastError } from "~/lib/toast";

import { audioProblem } from "./check-audio";

export interface UploadJob {
  file: File;
  /** From 0 to 1. */
  progress: number;
  /** Known once the whole file has arrived. */
  track: Track | null;
  error: string | null;
}

/** One file on its way to the server. */
export function useUpload(limits: Instance["limits"]) {
  const [job, setJob] = useState<UploadJob | null>(null);
  /** Why the chosen file was not accepted. */
  const [problem, setProblem] = useState<string>();
  const abort = useRef<AbortController>(null);
  /** Whoever waits for the upload to end, see `finished`. */
  const waiting = useRef<{ resolve: (t: Track) => void; reject: (e: Error) => void }>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const start = async (file: File) => {
    const refused = audioProblem(file, limits);

    if (refused) {
      return setProblem(refused);
    }

    setProblem(undefined);
    const controller = new AbortController();

    abort.current = controller;
    const update = (patch: Partial<UploadJob>) => setJob((j) => j && { ...j, ...patch });

    setJob((j) => ({ file, progress: 0, track: j?.track ?? null, error: null }));

    try {
      const track = await uploadAudio(file, (progress) => update({ progress }), controller.signal);

      update({ progress: 1, track });
      waiting.current?.resolve(track);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        return;
      }

      update({ error: (err as Error).message });
      waiting.current?.reject(err as Error);
    }
  };

  /** The uploaded track, as soon as there is one. */
  const finished = async (current: UploadJob): Promise<Track> => {
    if (current.track) {
      return current.track;
    }

    return new Promise((resolve, reject) => {
      waiting.current = { resolve, reject };

      // Nothing is under way after a failure, so this starts the upload again.
      if (current.error) {
        void start(current.file);
      }
    });
  };

  const discard = async () => {
    abort.current?.abort();
    const track = job?.track;

    setJob(null);

    if (track) {
      await api.deleteTrack({ params: { id: track.id } }).catch(toastError);
    }
  };

  return { job, problem, start, finished, discard };
}
