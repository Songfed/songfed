import { type ChildProcess, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect, type Page, test as base } from "@playwright/test";

const root = fileURLToPath(new URL("..", import.meta.url));

type Servers = { web: string; mock: string };

function run(file: string, env: Record<string, string>): ChildProcess {
  return spawn(process.execPath, [file], {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

async function up(url: string) {
  for (let i = 0; i < 150; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    ) {
      return;
    }

    await new Promise((r) => setTimeout(r, 200));
  }

  throw new Error(`${url} did not start`);
}

export const test = base.extend<
  {
    mock: (query: string) => Promise<void>;
    signIn: (who: "mara" | "listener" | "ada", page?: Page) => Promise<void>;
    quiet: void;
  },
  { servers: Servers }
>({
  servers: [
    async ({}, use, info) => {
      const mock = `http://127.0.0.1:${4300 + info.parallelIndex}`;
      const web = `http://127.0.0.1:${4400 + info.parallelIndex}`;
      const procs = [
        run("mock/server.ts", { MOCK_PORT: new URL(mock).port }),
        run("server.ts", {
          NODE_ENV: "production",
          HOST: "127.0.0.1",
          PORT: new URL(web).port,
          API_ORIGIN: mock,
        }),
      ];

      await Promise.all([up(`${mock}/api/v1/instance`), up(`${web}/healthz`)]);
      await use({ web, mock });

      for (const p of procs) {
        p.kill();
      }
    },
    { scope: "worker" },
  ],
  baseURL: async ({ servers }, use) => use(servers.web),
  mock: async ({ servers }, use) =>
    use(async (query) => {
      await fetch(`${servers.mock}/__set?${query}`, { method: "POST" });
    }),
  signIn: async ({ page }, use) =>
    use(async (who, p = page) => {
      const r = await p.request.post("/api/v1/auth/login", {
        data: { login: who, password: "listen-loudly" },
      });

      expect(r.ok()).toBe(true);
    }),
  // Runs for every test: clean data, and no uncaught errors or hydration warnings.
  quiet: [
    async ({ page, servers }, use) => {
      await fetch(`${servers.mock}/__reset`, { method: "POST" });
      const problems: string[] = [];

      page.on("pageerror", (e) => problems.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error" && !m.text().includes("Failed to load resource")) {
          problems.push(m.text());
        }
      });
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const player = (page: Page) => page.getByRole("region", { name: "Player", exact: true });
export const position = (page: Page) =>
  page.getByLabel("Position in track").inputValue().then(Number);
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

/** One second of a real, silent WAV file. */
export function wav(seconds = 1) {
  const data = 8000 * seconds;
  const b = Buffer.alloc(44 + data, 128);

  b.write("RIFF", 0);
  b.writeUInt32LE(36 + data, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(data, 40);

  return b;
}
