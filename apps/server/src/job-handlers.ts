import type { App } from "./app.ts";
import { announceTrack, withdrawComments } from "./federation/deliver/index.ts";
import { backfillUser } from "./federation/remote/backfill.ts";
import type { GiveUp, Handlers } from "./jobs.ts";
import { deleteExpired } from "./services/auth/cleanup.ts";
import { importFollow } from "./services/follow-lists.ts";
import {
  deleteOldTempDirs,
  drawRemoteWaveform,
  failTrack,
  processTrack,
} from "./services/processing.ts";
import { deleteOldPlays } from "./services/tracks/plays.ts";
import { verifyLinks } from "./services/users/links.ts";

/** What each kind of job does. */
export const jobHandlers = (app: App): Handlers => ({
  "process-track": ({ trackId }) => processTrack(app, trackId),
  "remote-waveform": ({ trackId }) => drawRemoteWaveform(app, trackId),
  "backfill-user": ({ userId }) => backfillUser(app, userId),
  "announce-track": ({ trackId }) => announceTrack(app, trackId),
  "withdraw-comments": (gone) => withdrawComments(app, gone),
  "verify-links": ({ userId }) => verifyLinks(app, userId),
  "import-follow": ({ userId, handle }) => importFollow(app, userId, handle),
  "delete-files": async ({ keys }) => {
    for (const key of keys) {
      await app.storage.delete(key);
    }
  },
  "send-mail": (mail) => app.mailer.send(mail),
  cleanup: async () => {
    await deleteExpired(app);
    await deleteOldPlays(app);
    await deleteOldTempDirs();
    await app.jobs.prune();
  },
});

/** What happens when a job has failed for the last time. */
export const afterLastTry = (app: App): GiveUp => ({
  "process-track": ({ trackId }) => failTrack(app, trackId),
});
