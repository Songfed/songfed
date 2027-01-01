import type { DocumentLoader } from "@fedify/fedify";

import { INSTANCE_ACTOR_ID } from "../instance.ts";
import type { Ctx } from "../objects.ts";

export type Loaders = { documentLoader?: DocumentLoader };

/** The HTTP status behind an error from a document loader, or 0. */
export const failedStatus = (error: unknown) =>
  (error as { response?: Response } | null)?.response?.status ?? 0;

/**
 * How much one piece of work may ask of other servers. What they send can name any
 * number of further addresses, and a list can have a next page forever.
 */
type Budget = { requests: number; seconds: number };
const ONE_ACTIVITY: Budget = { requests: 50, seconds: 60 };

/**
 * Requests signed by the instance, which servers in "authorized fetch" mode need.
 * Make a new loader for each piece of work, since each has its own budget.
 */
export async function signedLoader(
  ctx: Ctx,
  { requests, seconds }: Budget = ONE_ACTIVITY,
): Promise<DocumentLoader> {
  const signed = await ctx.getDocumentLoader({ identifier: INSTANCE_ACTOR_ID });
  const end = Date.now() + seconds * 1000;
  let left = requests;

  return async (url, options) => {
    if (left-- <= 0 || Date.now() > end) {
      throw new Error(`Asked for too much before ${url}`);
    }

    try {
      return await signed(url, options);
    } catch (error) {
      // Fedify signs without the query, so Funkwhale refuses pages that have one but shows them unsigned.
      if (![401, 403].includes(failedStatus(error)) || !new URL(url).search) {
        throw error;
      }

      return ctx.documentLoader(url, options);
    }
  };
}
