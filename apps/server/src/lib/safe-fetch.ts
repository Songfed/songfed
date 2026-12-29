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
        if (error) return callback(error, []);
        const allowed = addresses.filter(({ address }) => isPublicAddress(address));
        if (allowed.length === 0)
          return callback(new Error(`${hostname} has no public address`), []);
        if (options.all) return callback(null, allowed);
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

/** Downloads a file from another server to a local path. */
export async function downloadRemote(config: Config, url: string, path: string, maxBytes: number) {
  let target = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (target.protocol !== "https:" && target.protocol !== "http:")
      throw new Error("Not a web address");
    const host = target.hostname.replace(/^\[|\]$/g, "");
    // Literal addresses skip the lookup above.
    if (!config.FEDERATION_ALLOW_PRIVATE && isIP(host) && !isPublicAddress(host))
      throw new Error("Not a public address");
    const response = await fetch(target, {
      redirect: "manual",
      headers: { "user-agent": config.userAgent, accept: "audio/*, */*;q=0.5" },
      signal: AbortSignal.timeout(10 * 60_000),
      ...(config.FEDERATION_ALLOW_PRIVATE ? {} : { dispatcher: publicOnly }),
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      target = new URL(location, target);
      continue;
    }
    if (!response.ok || !response.body)
      throw new Error(`The other server answered ${response.status}`);
    if (Number(response.headers.get("content-length")) > maxBytes) {
      await response.body.cancel();
      throw new Error("The file is too large");
    }
    await pipeline(
      Readable.fromWeb(response.body as never),
      limitBytes(maxBytes),
      createWriteStream(path),
    );
    return;
  }
  throw new Error("Too many redirects");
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
