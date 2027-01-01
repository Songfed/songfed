import type { IncomingMessage, ServerResponse } from "node:http";

import { API_PREFIX, type Endpoint, type EndpointName, endpoints } from "@app/contract";

import type { Context } from "./context.ts";
import { Fail, missing } from "./errors.ts";
import { handlers } from "./handlers/index.ts";
import { db } from "./state.ts";

const routes = (Object.entries(endpoints) as [EndpointName, Endpoint][])
  .map(([name, endpoint]) => ({
    name,
    endpoint,
    keys: [...endpoint.path.matchAll(/:(\w+)/g)].map((m) => m[1]!),
    pattern: new RegExp(`^${API_PREFIX}${endpoint.path.replace(/:(\w+)/g, "([^/]+)")}$`),
  }))
  // Fixed segments win over parameters, as in the real router.
  .sort((a, b) => a.keys.length - b.keys.length);

function findRoute(method: string | undefined, path: string) {
  for (const { name, endpoint, keys, pattern } of routes) {
    const match = endpoint.method === method && pattern.exec(path);

    if (!match) {
      continue;
    }

    const params = Object.fromEntries(
      keys.map((key, i) => [key, decodeURIComponent(match[i + 1]!)]),
    );

    return { name, endpoint, params };
  }

  throw missing("That endpoint");
}

async function readBody(req: IncomingMessage) {
  const parts: Buffer[] = [];

  for await (const part of req) {
    parts.push(part as Buffer);
  }

  return Buffer.concat(parts);
}

/** Checks a value against the contract, so the mock refuses what the real API refuses. */
function parse(schema: Endpoint["params"] | Endpoint["body"], value: unknown) {
  if (!schema) {
    return {};
  }

  const result = schema.safeParse(value);

  if (result.success) {
    return result.data;
  }

  const fields: Record<string, string> = {};

  for (const issue of result.error.issues) {
    fields[issue.path.join(".")] ??= issue.message;
  }

  throw new Fail(400, "validation_failed", "Check the highlighted fields.", fields);
}

/** The signed-in account, if the endpoint lets this visitor in at all. */
function authenticate(token: string, { auth }: Endpoint) {
  const me = db.users.find((u) => u.id === db.sessions.get(token)) ?? null;

  if (!["none", "optional"].includes(auth) && !me) {
    throw new Fail(401, "unauthorized", "Sign in first.");
  }

  if (["moderator", "admin"].includes(auth) && db.me.get(me!.id)?.role === "user") {
    throw new Fail(403, "forbidden", "Moderators only.");
  }

  if (auth === "admin" && db.me.get(me!.id)?.role !== "admin") {
    throw new Fail(403, "forbidden", "Admins only.");
  }

  return me;
}

/** Tests can make the API slow or make writes fail, see `applySwitches`. */
async function misbehave(method: string | undefined) {
  if (db.slow) {
    await new Promise((resolve) => setTimeout(resolve, db.slow));
  }

  if (method === "GET" || db.failNext === 0) {
    return;
  }

  db.failNext--;
  throw new Fail(500, "internal", "Something went wrong on the server. Try again.");
}

export const sendJson = (res: ServerResponse, status: number, body: unknown) =>
  void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

/** Answers one API request through the contract's schemas. */
export async function serveApi(url: URL, req: IncomingMessage, res: ServerResponse) {
  const { name, endpoint, params } = findRoute(req.method, url.pathname);
  const file = await readBody(req);

  await misbehave(req.method);
  const token = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
  const cookies: string[] = [];
  const context: Context = {
    me: authenticate(token, endpoint),
    token,
    file,
    type: req.headers["content-type"] ?? "application/octet-stream",
    setCookie: (value) => cookies.push(value),
    params: parse(endpoint.params, params) as Record<string, string>,
    query: parse(endpoint.query, Object.fromEntries(url.searchParams)) as never,
    body: (endpoint.body
      ? parse(endpoint.body, JSON.parse(file.toString() || "{}"))
      : undefined) as never,
  };
  const answer = await handlers[name]!(context);

  if (cookies.length) {
    res.setHeader("set-cookie", cookies);
  }

  if (!endpoint.response) {
    return void res.writeHead(204).end();
  }

  sendJson(res, endpoint.status ?? 200, endpoint.response.parse(answer));
}
