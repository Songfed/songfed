import type { DocumentLoader } from "@fedify/fedify";

import { INSTANCE_ACTOR_ID } from "../instance.ts";
import type { Ctx } from "../objects.ts";

export type Loaders = { documentLoader?: DocumentLoader };

/** The HTTP status behind an error from a document loader, or 0. */
export const failedStatus = (error: unknown) =>
  (error as { response?: Response } | null)?.response?.status ?? 0;

/** Requests signed by the instance, which servers in "authorized fetch" mode need. */
export async function signedLoader(ctx: Ctx): Promise<DocumentLoader> {
  const signed = await ctx.getDocumentLoader({ identifier: INSTANCE_ACTOR_ID });
  return async (url, options) => {
    try {
      return await signed(url, options);
    } catch (error) {
      // Fedify signs without the query, so Funkwhale refuses pages that have one but shows them unsigned.
      if (![401, 403].includes(failedStatus(error)) || !new URL(url).search) throw error;
      return ctx.documentLoader(url, options);
    }
  };
}
