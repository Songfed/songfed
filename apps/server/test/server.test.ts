import { createServer, request, type Server } from "node:http";
import { type AddressInfo, createServer as createTcpServer } from "node:net";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { accounts } from "../src/db/schema/index.ts";
import { Jobs } from "../src/jobs.ts";
import {
  browser,
  failure,
  type Instance,
  PASSWORD,
  sleep,
  startInstance,
  until,
} from "./harness.ts";

const listen = (server: {
  listen: (port: number, host: string, done: () => void) => unknown;
  address: () => unknown;
}) =>
  new Promise<number>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)),
  );

let server: Instance;
let web: Server;
const mails: string[] = [];
const smtp = createTcpServer((socket) => {
  let data: string | null = null;

  socket.write("220 test\r\n");
  socket.on("data", (chunk) => {
    if (data !== null) {
      data += chunk;

      if (!data.endsWith("\r\n.\r\n")) {
        return;
      }

      mails.push(data);
      data = null;

      return socket.write("250 ok\r\n");
    }

    const line = chunk.toString();

    if (/^DATA/i.test(line)) {
      data = "";
    }

    if (/^DATA/i.test(line)) {
      socket.write("354 go\r\n");
    } else {
      socket.write(/^QUIT/i.test(line) ? "221 bye\r\n" : "250 ok\r\n");
    }
  });
  socket.on("error", () => {});
});

beforeAll(async () => {
  web = createServer(async (request, response) => {
    const chunks: Buffer[] = [];

    for await (const chunk of request) {
      chunks.push(chunk as Buffer);
    }

    response.setHeader("set-cookie", ["a=1", "b=2"]);

    if (request.url === "/moved") {
      return response.writeHead(302, { location: "/there" }).end();
    }

    response.setHeader("content-type", "application/json");
    const framedBy = request.url?.startsWith("/embed/") ? "*" : "'none'";

    response.setHeader("content-security-policy", `frame-ancestors ${framedBy}`);
    response.end(
      JSON.stringify({
        url: request.url,
        method: request.method,
        headers: request.headers,
        body: Buffer.concat(chunks).toString(),
      }),
    );
  });
  server = await startInstance({
    WEB_ORIGIN: `http://127.0.0.1:${await listen(web)}`,
    SMTP_URL: `smtp://127.0.0.1:${await listen(smtp)}`,
    DISABLE_RATE_LIMITS: "false",
    MAX_AUDIO_BYTES: "1000",
    MAX_IMAGE_BYTES: "1000",
    REGISTRATION_OPEN: "true",
  });
});
afterAll(async () => {
  await server?.stop();
  web?.close();
  smtp.close();
});

/** Sends a path exactly as written, which fetch() would tidy up. */
const raw = (path: string, headers: Record<string, string> = {}) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    request(`${server.origin}/`, { path, headers }, async (response) => {
      let body = "";

      for await (const chunk of response) {
        body += chunk;
      }

      resolve({ status: response.statusCode ?? 0, body });
    })
      .on("error", reject)
      .end();
  });

describe("web UI behind the server", () => {
  it("never sends a request to another host than the web UI", async () => {
    let reached = false;
    const inside = createServer((_request, response) => {
      reached = true;
      response.end("secret");
    });
    const port = await listen(inside);

    for (const path of [
      `//127.0.0.1:${port}/x`,
      `/\\127.0.0.1:${port}/x`,
      `http://127.0.0.1:${port}/x`,
    ]) {
      expect((await raw(path)).body).not.toContain("secret");
    }

    inside.close();
    expect(reached).toBe(false);
  });

  it("answers other API versions itself, or the two would ask each other forever", async () => {
    expect((await raw("/api/v2/instance")).status).toBe(404);
    expect((await raw("/api/v1x")).body).not.toContain('"url"');
  });

  it("answers broken addresses with 404", async () => {
    const accept = "application/activity+json";

    for (const path of ["/@%00", "/@%E0%A4%A", "/@alice%00/x"]) {
      expect((await raw(path, { accept })).status, path).toBe(404);
    }
  });

  it("passes pages through with their cookies, query and body", async () => {
    const response = await fetch(`${server.origin}/@alice?tab=likes`, {
      method: "POST",
      body: "hello",
      headers: { cookie: "session=x", "x-forwarded-for": "1.2.3.4" },
    });

    expect(await response.json()).toMatchObject({
      url: "/@alice?tab=likes",
      method: "POST",
      body: "hello",
      headers: {
        cookie: "session=x",
        "x-forwarded-host": server.domain,
        "x-forwarded-proto": "http",
      },
    });
    expect(response.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const moved = await fetch(`${server.origin}/moved`, { redirect: "manual" });

    expect([moved.status, moved.headers.get("location")]).toEqual([302, "/there"]);
    expect((await fetch(server.origin, { method: "HEAD" })).status).toBe(200);
  });
});

describe("other websites", () => {
  it("may show the player and no other page", async () => {
    const frames = async (path: string) =>
      (await fetch(server.origin + path)).headers.get("x-frame-options");

    expect(await frames("/embed/tracks/1")).toBeNull();

    for (const path of ["/@alice", "/api/v1/instance", "/healthz", "/media/x"]) {
      expect(await frames(path), path).toBe("SAMEORIGIN");
    }
  });
});

describe("email", () => {
  const linkIn = (mail: string) =>
    /token=3D([\w-]+(?:=\r\n[\w-]+)*)|token=([\w-]+)/
      .exec(mail)
      ?.slice(1)
      .find(Boolean)
      ?.replaceAll("=\r\n", "") ?? "";

  it("confirms the address", async () => {
    const { api, me } = await server.join("mailer");

    expect(me.emailVerified).toBe(false);
    const mail = await until("the email", async () =>
      mails.find((m) => m.includes("mailer@example.com")),
    );
    const upload = () =>
      failure(api.uploadTrack({ query: { filename: "a.mp3" }, file: new Blob(["x"]) }));

    expect(await upload()).toMatchObject({ status: 403 });
    await api.verifyEmail({ body: { token: linkIn(mail) } });
    expect(await upload()).not.toMatchObject({ status: 403 });
    expect((await api.getMe()).emailVerified).toBe(true);
    expect(await failure(api.verifyEmail({ body: { token: linkIn(mail) } }))).toMatchObject({
      status: 400,
      fields: { token: expect.any(String) },
    });
  });

  it("resets the password once, and says nothing about unknown addresses", async () => {
    const { api } = browser(server.origin);
    const before = mails.length;

    await api.requestPasswordReset({ body: { email: "unknown@example.com" } });
    await api.requestPasswordReset({ body: { email: "Mailer@example.com" } });
    const mail = await until("the reset email", async () =>
      mails.slice(before).find((m) => m.includes("Reset your")),
    );

    expect(mails.slice(before)).toHaveLength(1);
    const body = { token: linkIn(mail), password: "brand new password" };

    await api.confirmPasswordReset({ body });
    expect(await failure(api.confirmPasswordReset({ body }))).toMatchObject({ status: 400 });
    expect(
      await failure(api.login({ body: { login: "mailer", password: PASSWORD } })),
    ).toMatchObject({
      status: 401,
    });
    await api.login({ body: { login: "mailer", password: "brand new password" } });
  });
});

describe("limits", () => {
  it("slows down password guessing", async () => {
    const { api } = browser(server.origin);
    const answers: number[] = [];

    for (let i = 0; i < 12; i++) {
      answers.push(
        (await failure(api.login({ body: { login: "victim", password: "guess guess" } }))).status,
      );
    }

    expect(answers.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(answers.at(-1)).toBe(429);
  });

  it("limits plays from one address, whatever the browser calls itself", async () => {
    const url = `${server.origin}/api/v1/tracks/00000000-0000-4000-8000-000000000000/plays`;
    const statuses = new Set<number>();

    for (let i = 0; i < 31; i++) {
      const batch = Array.from({ length: 10 }, (_, j) =>
        fetch(url, { method: "POST", headers: { "user-agent": `Browser ${i}-${j}` } }),
      );

      for (const response of await Promise.all(batch)) {
        statuses.add(response.status);
      }
    }

    expect([...statuses].sort()).toEqual([404, 429]);
  });

  it("refuses files that are too large, with or without a stated length", async () => {
    const { api, cookie, me } = await server.join("big");

    await server.running.app.db
      .update(accounts)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(accounts.userId, me.id));
    expect(
      await failure(
        api.uploadTrack({ query: { filename: "a.mp3" }, file: new Blob(["x".repeat(2000)]) }),
      ),
    ).toMatchObject({ status: 413 });
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(2000));
        controller.close();
      },
    });
    const chunked = await fetch(`${server.origin}/api/v1/me/avatar`, {
      method: "PUT",
      headers: { cookie: cookie() },
      body: stream,
      duplex: "half",
    } as RequestInit);

    expect(chunked.status).toBe(413);
  });

  it("takes no uploads when the disk is almost full", async () => {
    const full = await startInstance({ MIN_FREE_BYTES: String(Number.MAX_SAFE_INTEGER) });

    try {
      const { api } = await full.join("late");

      expect(
        await failure(api.uploadTrack({ query: { filename: "a.mp3" }, file: new Blob(["x"]) })),
      ).toMatchObject({ status: 413, message: expect.stringContaining("out of space") });
    } finally {
      await full.stop();
    }
  });
});

describe("jobs", () => {
  it("runs each job once across workers, retries failures and gives up in the end", async () => {
    const { db, log } = server.running.app;
    const seen: string[] = [];
    let failures = 0;
    const handlers = {
      "process-track": async ({ trackId }: { trackId: string }) => void seen.push(trackId),
      "remote-waveform": async () => {
        failures++;
        throw new Error("broken");
      },
    };

    await server.running.app.jobs.stop(100); // only the workers below
    const workers = [new Jobs(db, log), new Jobs(db, log)];

    for (let i = 0; i < 20; i++) {
      await workers[0]?.add("process-track", { trackId: `t${i}` });
    }

    await workers[0]?.add("remote-waveform", { trackId: "x" }, { key: "x" });
    await workers[0]?.add("remote-waveform", { trackId: "x" }, { key: "x" }); // same key: ignored

    for (const worker of workers) {
      worker.start(handlers as never, 2);
    }

    await until("all jobs", async () => seen.length >= 20);
    await sleep(300);
    expect([...seen].sort()).toEqual(Array.from({ length: 20 }, (_, i) => `t${i}`).sort());
    expect(failures).toBe(1);
    await db.execute("update jobs set run_at = now() where type = 'remote-waveform'");
    await until(
      "the last attempt",
      async () =>
        (
          await db.execute(
            "select 1 from jobs where type = 'remote-waveform' and failed_at is not null",
          )
        ).length === 1,
    );
    expect(failures).toBe(2);
    await Promise.all(workers.map((worker) => worker.stop()));
  });

  it("gives up on a job that takes the process down every time", async () => {
    const { db, log } = server.running.app;
    const jobs = new Jobs(db, log);
    let ran = 0;
    const lost: string[] = [];

    await jobs.add("process-track", { trackId: "bomb" });
    await db.execute(sql`update jobs set attempts = 6 where payload->>'trackId' = 'bomb'`);
    jobs.start({ "process-track": async () => void ran++ } as never, 1, {
      "process-track": async ({ trackId }) => void lost.push(trackId),
    });
    await until("giving up", async () => lost.length > 0);
    await jobs.stop();
    expect({ ran, lost }).toEqual({ ran: 0, lost: ["bomb"] });
  });
});

describe("inbox size", () => {
  it("refuses a huge activity, also when its length is not announced", async () => {
    const chunk = new Uint8Array(256 * 1024).fill(32);
    let sent = 0;
    const body = new ReadableStream({
      pull(controller) {
        if (sent++ < 8) {
          controller.enqueue(chunk);
        } else {
          controller.close();
        }
      },
    });
    const headers = { "content-type": "application/activity+json" };
    const url = `${server.origin}/ap/inbox`;
    const chunked = await fetch(url, {
      method: "POST",
      headers,
      body,
      duplex: "half",
    } as RequestInit);

    expect(chunked.status).toBe(413);
    const announced = await fetch(url, {
      method: "POST",
      headers,
      body: new Uint8Array(2 * 1024 * 1024),
    });

    expect(announced.status).toBe(413);
  });
});
