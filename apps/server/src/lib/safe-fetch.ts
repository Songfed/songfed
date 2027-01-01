import { lookup } from "node:dns";
import { createWriteStream } from "node:fs";
import { isIP } from "node:net";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";

import type { Config } from "../config.ts";

export const isPublicAddress = (address: string) => ipaddr.process(address).range() === "unicast";

/**
 * Resolves names itself and connects only to public addresses, so a URL from
 * another server can't reach this machine or its network, redirects included.
 */
const publicOnly = new Agent({
  connect: {
    timeout: 10_000,
    lookup: (hostname, options, callback) => {
      lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) {
          return callback(error, []);
        }

        const allowed = addresses.filter(({ address }) => isPublicAddress(address));

        if (allowed.length === 0) {
          return callback(new Error(`${hostname} has no public address`), []);
        }

        if (options.all) {
          return callback(null, allowed);
        }

        const [first] = allowed;

        (callback as (e: null, address: string, family: number) => void)(
          null,
          first?.address ?? "",
          first?.family ?? 4,
        );
      });
    },
  },
  headersTimeout: 15_000,
  bodyTimeout: 30_000,
});

/** Asks another server for something, following redirects. Returns only good answers. */
async function openRemote(config: Config, url: string, accept: string, timeoutMs: number) {
  let target = new URL(url);

  for (let hop = 0; hop < 5; hop++) {
    if (target.protocol !== "https:" && target.protocol !== "http:") {
      throw new Error("Not a web address");
    }

    const host = target.hostname.replace(/^\[|\]$/g, "");

    // Literal addresses skip the lookup above.
    if (!config.FEDERATION_ALLOW_PRIVATE && isIP(host) && !isPublicAddress(host)) {
      throw new Error("Not a public address");
    }

    const response = await fetch(target, {
      redirect: "manual",
      headers: { "user-agent": config.userAgent, accept },
      signal: AbortSignal.timeout(timeoutMs),
      dispatcher: config.FEDERATION_ALLOW_PRIVATE ? undefined : publicOnly,
    });
    const location = response.headers.get("location");

    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      target = new URL(location, target);
      continue;
    }

    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error(`The other server answered ${response.status}`);
    }

    return { url: target, headers: response.headers, body: response.body };
  }

  throw new Error("Too many redirects");
}

/** Downloads a file from another server to a local path. */
export async function downloadRemote(config: Config, url: string, path: string, maxBytes: number) {
  const { headers, body } = await openRemote(config, url, "audio/*, */*;q=0.5", 10 * 60_000);

  if (Number(headers.get("content-length")) > maxBytes) {
    await body.cancel();
    throw new Error("The file is too large");
  }

  await pipeline(Readable.fromWeb(body as never), limitBytes(maxBytes), createWriteStream(path));
}

/** The start of a page or document on another server, and the address that it was found at. */
export async function readRemote(
  config: Config,
  url: string,
  { accept, maxBytes }: { accept: string; maxBytes: number },
) {
  const { url: foundAt, body } = await openRemote(config, url, accept, 10_000);
  const chunks: Uint8Array[] = [];
  let size = 0;

  for await (const chunk of body) {
    chunks.push(chunk as Uint8Array);
    size += (chunk as Uint8Array).length;

    // Leaving the loop also ends the download.
    if (size >= maxBytes) {
      break;
    }
  }

  return { url: foundAt, text: Buffer.concat(chunks).subarray(0, maxBytes).toString() };
}

export class TooLargeError extends Error {}

/** Passes data through until it gets too long. */
export function limitBytes(max: number) {
  let total = 0;

  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      total += chunk.length;
      callback(total > max ? new TooLargeError("Too large") : null, chunk);
    },
  });
}
