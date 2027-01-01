import { chmod, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };

      server.close(() => resolve(port));
    });
  });

/** Uses TEST_DATABASE_URL (a user that may create databases), or starts a PostgreSQL just for the tests. */
export default async function setup(project: TestProject) {
  if (process.env.TEST_DATABASE_URL) {
    project.provide("databaseUrl", process.env.TEST_DATABASE_URL);

    return;
  }

  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dir = await mkdtemp(join(tmpdir(), "test-pg-"));

  // Root can't run PostgreSQL, so another user must get in here.
  if (process.getuid?.() === 0) {
    await chmod(dir, 0o777);
  }

  const port = await freePort();
  const pg = new EmbeddedPostgres({
    databaseDir: join(dir, "db"),
    port,
    user: "postgres",
    password: "postgres",
    persistent: false,
    createPostgresUser: process.getuid?.() === 0,
    postgresFlags: ["-c", "fsync=off", "-c", "max_connections=300"],
    onLog: () => {},
    onError: () => {},
  });

  await pg.initialise();
  await pg.start();
  project.provide("databaseUrl", `postgres://postgres:postgres@127.0.0.1:${port}/postgres`);

  return async () => {
    await pg.stop();
    await rm(dir, { recursive: true, force: true });
  };
}
