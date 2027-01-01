import { createHash, createSign, createVerify, generateKeyPairSync } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";

import { freePort } from "./harness.ts";

export type Json = Record<string, unknown> & { type?: string; object?: unknown };

const CONTEXT = [
  "https://www.w3.org/ns/activitystreams",
  "https://w3id.org/security/v1",
  {
    ostatus: "http://ostatus.org#",
    atomUri: "ostatus:atomUri",
    inReplyToAtomUri: "ostatus:inReplyToAtomUri",
    conversation: "ostatus:conversation",
    sensitive: "as:sensitive",
    toot: "http://joinmastodon.org/ns#",
    votersCount: "toot:votersCount",
    Hashtag: "as:Hashtag",
    manuallyApprovesFollowers: "as:manuallyApprovesFollowers",
    blurhash: "toot:blurhash",
    schema: "http://schema.org#",
    PropertyValue: "schema:PropertyValue",
    value: "schema:value",
    focalPoint: { "@container": "@list", "@id": "toot:focalPoint" },
  },
];

export const PUBLIC = "https://www.w3.org/ns/activitystreams#Public";

/**
 * A stand-in for a Mastodon server. It shares no code with this project or with
 * Fedify: it signs and checks requests with node:crypto, by the older HTTP
 * Signatures draft that Mastodon has always used, and writes JSON by hand.
 */
export async function startMastodon(username = "mona") {
  const port = await freePort();
  const host = `localhost:${port}`;
  const origin = `http://${host}`;
  const actorId = `${origin}/users/${username}`;
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const received: Json[] = [];
  /** Which inbox each activity came to. */
  const paths = new Map<Json, string>();
  const rejected: string[] = [];
  /** Paths that answer 410 Gone. */
  const gone = new Set<string>();
  /** Paths that answer 500 after this many good answers. */
  const failing = new Map<string, number>();
  const objects = new Map<string, Json>();

  const actor: Json = {
    "@context": CONTEXT,
    id: actorId,
    type: "Person",
    preferredUsername: username,
    name: "Mona :verified:",
    summary: "<p>Hello <script>alert(1)</script>there</p>",
    url: `${origin}/@${username}`,
    inbox: `${actorId}/inbox`,
    outbox: `${actorId}/outbox`,
    followers: `${actorId}/followers`,
    following: `${actorId}/following`,
    endpoints: { sharedInbox: `${origin}/inbox` },
    manuallyApprovesFollowers: false,
    published: "2022-11-05T00:00:00Z",
    icon: { type: "Image", mediaType: "image/png", url: `${origin}/avatar.png` },
    attachment: [
      {
        type: "PropertyValue",
        name: "Web",
        value:
          '<a href="https://mona.example" rel="me nofollow noopener" target="_blank">mona.example</a>',
      },
    ],
    publicKey: {
      id: `${actorId}#main-key`,
      owner: actorId,
      publicKeyPem: publicKey.export({ type: "spki", format: "pem" }),
    },
  };

  objects.set("/outbox", {
    "@context": CONTEXT,
    id: `${actorId}/outbox`,
    type: "OrderedCollection",
    totalItems: 0,
    orderedItems: [],
  });

  const keys = new Map<string, string>();
  const fetchKey = async (keyId: string) => {
    const response = await fetch(keyId, { headers: { accept: "application/activity+json" } });
    const owner = (await response.json()) as { publicKey?: { publicKeyPem: string } };

    return owner.publicKey?.publicKeyPem;
  };

  async function isSigned(
    method: string,
    path: string,
    headers: IncomingHttpHeaders,
    body: string,
  ) {
    const header = headers.signature;

    // The newer standard isn't understood.
    if (typeof header !== "string" || !header.includes("keyId=")) {
      return false;
    }

    const part = Object.fromEntries(
      [...header.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2] ?? ""]),
    ) as Record<string, string>;
    const digest = `SHA-256=${createHash("sha256").update(body).digest("base64")}`;

    if (headers.digest !== digest) {
      return false;
    }

    const text = (part.headers ?? "date")
      .split(" ")
      .map((name) =>
        name === "(request-target)"
          ? `(request-target): ${method.toLowerCase()} ${path}`
          : `${name}: ${headers[name]}`,
      )
      .join("\n");
    // Like Mastodon, it keeps the keys of people it has met.
    const keyId = part.keyId ?? "";
    const pem = keys.get(keyId) ?? (await fetchKey(keyId));

    if (!pem) {
      return false;
    }

    keys.set(keyId, pem);

    return createVerify("sha256")
      .update(text)
      .verify(pem, part.signature ?? "", "base64");
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", origin);
    const chunks: Buffer[] = [];

    for await (const chunk of request) {
      chunks.push(chunk as Buffer);
    }

    const body = Buffer.concat(chunks).toString();
    const send = (
      status: number,
      json?: unknown,
      type = "application/activity+json; charset=utf-8",
    ) => {
      response.writeHead(status, { "content-type": type });
      response.end(json === undefined ? "" : JSON.stringify(json));
    };

    if (gone.has(url.pathname)) {
      return send(410);
    }

    const goodAnswers = failing.get(url.pathname);

    if (goodAnswers === 0) {
      return send(500);
    }

    if (goodAnswers) {
      failing.set(url.pathname, goodAnswers - 1);
    }

    if (request.method === "POST") {
      if (!(await isSigned("POST", url.pathname, request.headers, body))) {
        rejected.push(url.pathname);

        return send(401, { error: "Request not signed" });
      }

      const activity = JSON.parse(body) as Json;

      received.push(activity);
      paths.set(activity, url.pathname);

      return send(202);
    }

    if (url.pathname === "/.well-known/webfinger") {
      return send(
        200,
        {
          subject: `acct:${username}@${host}`,
          aliases: [`${origin}/@${username}`, actorId],
          links: [{ rel: "self", type: "application/activity+json", href: actorId }],
        },
        "application/jrd+json",
      );
    }

    if (url.pathname === `/users/${username}`) {
      return send(200, actor);
    }

    const object = objects.get(url.pathname.replace(`/users/${username}/outbox`, "/outbox"));

    return object ? send(200, object) : send(404);
  });

  await new Promise<void>((resolve) => server.listen(port, "localhost", resolve));

  /** Signs like Mastodon and posts to an inbox. `overrides` can break the request on purpose. */
  async function post(
    inbox: string,
    activity: Json,
    overrides: { body?: string; keyId?: string } = {},
  ) {
    const target = new URL(inbox);
    const body = JSON.stringify({ "@context": CONTEXT, ...activity });
    const date = new Date().toUTCString();
    const digest = `SHA-256=${createHash("sha256").update(body).digest("base64")}`;
    const text = [
      `(request-target): post ${target.pathname}`,
      `host: ${target.host}`,
      `date: ${date}`,
      `digest: ${digest}`,
      "content-type: application/activity+json",
    ].join("\n");
    const signature = createSign("sha256").update(text).sign(privateKey, "base64");

    return fetch(inbox, {
      method: "POST",
      body: overrides.body ?? body,
      headers: {
        date,
        digest,
        "content-type": "application/activity+json",
        signature: `keyId="${overrides.keyId ?? `${actorId}#main-key`}",algorithm="rsa-sha256",headers="(request-target) host date digest content-type",signature="${signature}"`,
      },
    });
  }

  let serial = 0;
  const note = (fields: Json): Json => {
    const id = `${actorId}/statuses/${1000 + ++serial}`;

    return {
      id,
      type: "Note",
      summary: null,
      inReplyTo: null,
      published: new Date().toISOString(),
      url: `${origin}/@${username}/${1000 + serial}`,
      attributedTo: actorId,
      to: [PUBLIC],
      cc: [`${actorId}/followers`],
      sensitive: false,
      content: "<p>Hi</p>",
      attachment: [],
      tag: [],
      ...fields,
    };
  };
  const create = (object: Json): Json => ({
    id: `${object.id}/activity`,
    type: "Create",
    actor: actorId,
    published: object.published,
    to: object.to,
    cc: object.cc,
    object,
  });

  return {
    origin,
    host,
    actorId,
    handle: `${username}@${host}`,
    received,
    paths,
    rejected,
    gone,
    failing,
    objects,
    actor,
    post,
    note,
    create,
    activity: (type: string, object: unknown, fields: Json = {}): Json => ({
      id: `${origin}/${++serial}-${type}`,
      type,
      actor: actorId,
      object,
      ...fields,
    }),
    stop: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
