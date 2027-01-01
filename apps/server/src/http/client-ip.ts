import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";
import ipaddr from "ipaddr.js";

import type { App } from "../app.ts";

const LOOPBACK = /^(127\.|::1$|::ffff:127\.)/;

/**
 * The visitor's address. A forwarded one counts only from this machine (the web
 * UI while it renders, or a local proxy) or when TRUST_PROXY is on.
 */
export function clientIp(app: App, c: Context): string {
  let peer = "unknown";

  try {
    peer = getConnInfo(c).remote.address ?? "unknown";
  } catch {
    // No socket when a test calls the app directly.
  }

  const forwarded = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();

  return networkOf(forwarded && (app.config.TRUST_PROXY || LOOPBACK.test(peer)) ? forwarded : peer);
}

/** An IPv6 visitor owns at least a /64, so limits count that and not each address in it. */
export function networkOf(address: string): string {
  if (!ipaddr.isValid(address)) {
    return address;
  }

  const ip = ipaddr.process(address);

  if (ip.kind() === "ipv4") {
    return ip.toString();
  }

  return `${(ip as ipaddr.IPv6).parts
    .slice(0, 4)
    .map((part) => part.toString(16))
    .join(":")}::`;
}
