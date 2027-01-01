import { and, eq, isNull, lt, sql } from "drizzle-orm";
import type { Logger } from "pino";

import type { Db, Tx } from "./db/index.ts";
import { jobs } from "./db/schema/index.ts";

/** Comments of people here that went away with a track, and who may hold a copy. */
export type Withdrawal = {
  comments: { id: string; userId: string }[];
  /** Ids of people on other servers. */
  audience: string[];
  /** Whether the authors' followers got the comments too. */
  public: boolean;
};

export type JobPayloads = {
  "process-track": { trackId: string };
  "remote-waveform": { trackId: string };
  "backfill-user": { userId: string };
  "announce-track": { trackId: string };
  "withdraw-comments": Withdrawal;
  "verify-links": { userId: string };
  "import-follow": { userId: string; handle: string };
  "delete-files": { keys: string[] };
  "send-mail": { to: string; subject: string; text: string };
  cleanup: Record<string, never>;
};

export type JobType = keyof JobPayloads;
export type Handlers = { [T in JobType]: (payload: JobPayloads[T]) => Promise<void> };
export type GiveUp = { [T in JobType]?: (payload: JobPayloads[T]) => Promise<void> };

const ATTEMPTS: Record<JobType, number> = {
  "process-track": 6,
  "remote-waveform": 2,
  "backfill-user": 3,
  "announce-track": 6,
  "withdraw-comments": 3,
  "verify-links": 2,
  "import-follow": 3,
  "delete-files": 8,
  "send-mail": 6,
  cleanup: 3,
};

/** A running job renews its lease, so a restart delays it by two minutes at most. */
const LEASE_SECONDS = 120;
/**
 * These get workers of their own. Other servers answer as slowly as they like, and
 * must not keep the uploads and emails of people here waiting.
 */
const UPLOADS: JobType[] = ["process-track"];
const WAVEFORMS: JobType[] = ["remote-waveform"];
const BACKFILLS: JobType[] = ["backfill-user", "verify-links"];
const IMPORTS: JobType[] = ["import-follow"];

/**
 * A small job queue in PostgreSQL. Claiming a job moves its `run_at` past a
 * lease that is renewed while it runs, so another worker picks it up again if this one dies.
 */
export class Jobs {
  readonly #db: Db;
  readonly #log: Logger;
  #handlers: Handlers | undefined;
  #giveUp: GiveUp = {};
  #stopping = false;
  #loops: Promise<void>[] = [];
  readonly #wakers = new Set<() => void>();

  constructor(db: Db, log: Logger) {
    this.#db = db;
    this.#log = log;
  }

  /**
   * Pass the transaction that the job belongs to, so both commit together. Workers find
   * such a job within two seconds, or at once when you call `wake` after the transaction.
   */
  async add<T extends JobType>(
    type: T,
    payload: JobPayloads[T],
    options: { tx?: Tx; key?: string; delaySeconds?: number } = {},
  ) {
    await (options.tx ?? this.#db)
      .insert(jobs)
      .values({
        type,
        payload,
        dedupeKey: options.key ? `${type}:${options.key}` : null,
        runAt: new Date(Date.now() + (options.delaySeconds ?? 0) * 1000),
      })
      .onConflictDoNothing();

    this.wake();
  }

  /**
   * Adds many jobs of one kind at once. They become ready one after another, so that
   * someone who comes later with a short list doesn't wait for all of a long one.
   */
  async addMany<T extends JobType>(
    type: T,
    items: { payload: JobPayloads[T]; key: string }[],
    everyMs: number,
  ) {
    const start = Date.now();

    for (let i = 0; i < items.length; i += 1000) {
      await this.#db
        .insert(jobs)
        .values(
          items.slice(i, i + 1000).map(({ payload, key }, j) => ({
            type,
            payload,
            dedupeKey: `${type}:${key}`,
            runAt: new Date(start + (i + j) * everyMs),
          })),
        )
        .onConflictDoNothing();
    }

    this.wake();
  }

  /** Lets idle workers look for a job now. */
  wake() {
    for (const wake of this.#wakers) {
      wake();
    }
  }

  /** Forgets jobs that failed for good two weeks ago. */
  async prune() {
    await this.#db
      .delete(jobs)
      .where(lt(jobs.failedAt, new Date(Date.now() - 14 * 24 * 3_600_000)));
  }

  /** `giveUp` runs when a job has failed for the last time. */
  start(handlers: Handlers, uploadsAtOnce: number, giveUp: GiveUp = {}) {
    this.#handlers = handlers;
    this.#giveUp = giveUp;
    const quick = (Object.keys(ATTEMPTS) as JobType[]).filter(
      (type) => ![...UPLOADS, ...WAVEFORMS, ...BACKFILLS, ...IMPORTS].includes(type),
    );

    this.#loops = [
      ...Array.from({ length: uploadsAtOnce }, () => this.#loop(UPLOADS)),
      this.#loop(WAVEFORMS),
      ...Array.from({ length: 2 }, () => this.#loop(BACKFILLS)),
      ...Array.from({ length: 3 }, () => this.#loop(IMPORTS)),
      ...Array.from({ length: 3 }, () => this.#loop(quick)),
    ];
  }

  /** Waits for running jobs, up to a limit; unfinished ones run again later. */
  async stop(timeoutMs = 20_000) {
    this.#stopping = true;

    this.wake();

    await Promise.race([
      Promise.all(this.#loops),
      new Promise((resolve) => setTimeout(resolve, timeoutMs).unref()),
    ]);
  }

  /** Runs one ready job. Returns false when there is none. */
  async runOne(types: JobType[]): Promise<boolean> {
    const list = sql.join(
      types.map((type) => sql`${type}`),
      sql`, `,
    );
    const [job] = await this.#db.execute<{
      id: string;
      type: JobType;
      payload: never;
      attempts: number;
    }>(sql`
      update jobs set attempts = attempts + 1,
        run_at = now() + ${LEASE_SECONDS} * interval '1 second'
      where id = (
        select id from jobs where failed_at is null and run_at <= now() and type in (${list})
        order by run_at limit 1 for update skip locked
      )
      returning id, type, payload, attempts`);

    if (!job) {
      return false;
    }

    const mine = and(eq(jobs.id, job.id), eq(jobs.attempts, job.attempts));
    const renew = setInterval(() => {
      const runAt = new Date(Date.now() + LEASE_SECONDS * 1000);

      this.#db
        .update(jobs)
        .set({ runAt })
        .where(and(mine, isNull(jobs.failedAt)))
        .catch((err) => this.#log.warn({ err, job: job.type }, "could not renew a job's lease"));
    }, 30_000).unref();

    try {
      // More attempts than allowed means that it took the whole process down each time.
      if (job.attempts > ATTEMPTS[job.type]) {
        throw new Error("The worker stopped during every attempt");
      }

      await this.#handlers?.[job.type](job.payload);
      await this.#db.delete(jobs).where(mine);
    } catch (error) {
      clearInterval(renew); // or it could undo the time set below
      const final = job.attempts >= ATTEMPTS[job.type];

      this.#log.warn({ err: error, job: job.type, attempt: job.attempts, final }, "job failed");
      await this.#db
        .update(jobs)
        .set({
          lastError: String(error).slice(0, 2000),
          runAt: new Date(Date.now() + 5000 * 4 ** (job.attempts - 1)),
          // What is undefined stays as it is.
          failedAt: final ? new Date() : undefined,
          dedupeKey: final ? null : undefined,
        })
        .where(and(mine, isNull(jobs.failedAt)));

      if (final) {
        await this.#giveUp[job.type]?.(job.payload);
      }
    } finally {
      clearInterval(renew);
    }

    return true;
  }

  async #loop(types: JobType[]) {
    while (!this.#stopping) {
      const worked = await this.runOne(types).catch((error) => {
        this.#log.error({ err: error }, "could not read the job queue");

        return false;
      });

      if (!worked && !this.#stopping) {
        await new Promise<void>((resolve) => {
          const wake = () => {
            clearTimeout(timer);
            this.#wakers.delete(wake);
            resolve();
          };
          const timer = setTimeout(wake, 2000);

          this.#wakers.add(wake);
        });
      }
    }
  }
}
