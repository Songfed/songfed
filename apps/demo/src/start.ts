/**
 * Runs everything on this computer with one command, for trying it out:
 * a database, two servers that federate with each other, and the web UI for each.
 * Data stays in data/demo. Needs only Node and pnpm.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { fileURLToPath } from "node:url";

import brand from "@app/brand";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import ffprobe from "@ffprobe-installer/ffprobe";
import EmbeddedPostgres from "embedded-postgres";

import { PASSWORD, seed, until } from "./seed.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const data = `${root}data/demo`;
const PORTS = {
  main: 3000,
  mainWeb: 3001,
  second: 3100,
  secondWeb: 3101,
  database: 54_329,
};

// Two host names, because browsers share cookies between ports of one host.
const MAIN = `http://localhost:${PORTS.main}`;
const SECOND = `http://127.0.0.1:${PORTS.second}`;

const say = (line: string) => console.log(`\u001b[36m▸\u001b[0m ${line}`);
const children = new Set<ChildProcess>();
let stopping = false;

const inUse = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" });

    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

/** Keeps a program running: starts it again if it stops by itself. */
function keep(
  name: string,
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string>,
) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "inherit", "inherit"],
    detached: true, // its own process group, so that npm and pnpm can't leave their programs behind
  });

  children.add(child);
  child.on("exit", (code) => {
    children.delete(child);

    if (stopping) {
      return;
    }

    say(`${name} stopped (${code}). Starting it again`);
    setTimeout(() => !stopping && keep(name, command, args, cwd, env), 1500);
  });
}

function build(name: string, command: string, args: string[], cwd: string) {
  say(`Building ${name}`);
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, NODE_ENV: "production" },
  });

  if (result.status !== 0) {
    console.error(result.stdout, result.stderr);
    throw new Error(`Could not build ${name}`);
  }
}

const answers = (url: string) => until(async () => (await fetch(url)).status < 500);

for (const port of Object.values(PORTS)) {
  if (await inUse(port)) {
    console.error(
      `Port ${port} is in use. Close the program that uses it (perhaps another demo) and try again.`,
    );
    process.exit(1);
  }
}

mkdirSync(data, { recursive: true });

// These packages don't always mark their programs as executable.
for (const { path } of [ffmpeg, ffprobe]) {
  chmodSync(path, 0o755);
}

const seeded = `${data}/seeded`;
const databaseDir = `${data}/postgres-18`;
const database = new EmbeddedPostgres({
  databaseDir,
  port: PORTS.database,
  user: "postgres",
  password: "postgres",
  persistent: true,
  createPostgresUser: process.getuid?.() === 0,
  onLog: () => {},
  onError: () => {},
});

function signalGroup(child: ChildProcess, signal: NodeJS.Signals) {
  try {
    if (child.pid) {
      process.kill(-child.pid, signal);
    }
  } catch {
    // It is gone already.
  }
}

async function stop(code: number) {
  if (stopping) {
    return;
  }

  stopping = true;
  say("Stopping");
  const running = [...children];

  for (const child of running) {
    signalGroup(child, "SIGTERM");
  }

  await Promise.race([
    Promise.all(
      running.map(
        (child) =>
          new Promise<void>((resolve) => {
            if (child.exitCode !== null) {
              resolve();
            } else {
              child.once("exit", () => resolve());
            }
          }),
      ),
    ),
    new Promise((resolve) => setTimeout(resolve, 15_000)),
  ]);

  for (const child of children) {
    signalGroup(child, "SIGKILL");
  }

  await database.stop().catch(() => {});
  process.exit(code);
}
process.on("SIGINT", () => void stop(0));
process.on("SIGTERM", () => void stop(0));

try {
  say("Starting the database");

  if (!existsSync(`${databaseDir}/PG_VERSION`)) {
    await database.initialise();
  }

  await database.start();

  for (const name of ["main", "second"]) {
    // Without the marker the first run was cut short, so begin again with empty servers.
    if (!existsSync(seeded)) {
      await database.dropDatabase(name).catch(() => {});
      rmSync(`${data}/media-${name}`, { recursive: true, force: true });
    }

    await database.createDatabase(name).catch(() => {});
  }

  const hasWeb = existsSync(`${root}apps/web/package.json`);

  if (hasWeb) {
    build("the web app", "pnpm", ["--filter", "@app/web", "build"], root);
  }

  for (const [name, origin, port, webPort] of [
    ["main", MAIN, PORTS.main, PORTS.mainWeb],
    ["second", SECOND, PORTS.second, PORTS.secondWeb],
  ] as const) {
    keep(`the ${name} server`, process.execPath, ["src/main.ts"], `${root}apps/server`, {
      NODE_ENV: "development",
      LOG_LEVEL: "warn",
      PUBLIC_URL: origin,
      PORT: String(port),
      HOST: "127.0.0.1",
      WEB_ORIGIN: `http://127.0.0.1:${webPort}`,
      DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${PORTS.database}/${name}`,
      STORAGE_DIR: `${data}/media-${name}`,
      FEDERATION_ALLOW_PRIVATE: "true",
      INSTANCE_NAME: name === "main" ? brand.name : `${brand.name} Two`,
      FFMPEG_PATH: process.env.FFMPEG_PATH ?? ffmpeg.path,
      FFPROBE_PATH: process.env.FFPROBE_PATH ?? ffprobe.path,
    });

    if (hasWeb) {
      keep(`the ${name} web app`, "pnpm", ["--filter", "@app/web", "start"], root, {
        NODE_ENV: "production",
        PORT: String(webPort),
        HOST: "127.0.0.1",
        API_ORIGIN: `http://127.0.0.1:${port}`,
      });
    }
  }

  await Promise.all([answers(`${MAIN}/readyz`), answers(`${SECOND}/readyz`)]);

  if (!existsSync(seeded)) {
    await seed(MAIN, SECOND, say);
    const admin = spawnSync(process.execPath, ["src/cli.ts", "set-role", "demo", "admin"], {
      cwd: `${root}apps/server`,
      encoding: "utf8",
      env: {
        ...process.env,
        PUBLIC_URL: MAIN,
        DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${PORTS.database}/main`,
        STORAGE_DIR: `${data}/media-main`,
      },
    });

    if (admin.status !== 0) {
      throw new Error(`Could not make demo an admin: ${admin.stderr}`);
    }

    writeFileSync(seeded, new Date().toISOString());
  }

  if (hasWeb) {
    await Promise.all([answers(MAIN), answers(SECOND)]);
  }

  console.log(`
  ${brand.name} is running.

  App             ${MAIN}      sign in as demo / ${PASSWORD}
  Second server   ${SECOND}      sign in as nocturne / ${PASSWORD}

  Every demo account has the same password. Press Ctrl+C to stop.
  To start over, stop it and delete ${data}
`);
} catch (error) {
  console.error(error);
  await stop(1);
}
