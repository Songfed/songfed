import { redirect } from "react-router";

import { ApiError } from "~/lib/api/client";
import { load, serverApi } from "~/lib/api/server";

import type { Route } from "./+types/authorize-interaction";

/**
 * Other servers send people here who typed their handle there, to follow someone or answer
 * something from their account on this server. Opens the page here; the person does the rest.
 */
export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async () => {
    const asked = new URL(request.url).searchParams.get("uri") ?? "";
    const q = asked
      .trim()
      .replace(/^acct:/, "")
      .slice(0, 1000);

    if (!q) {
      throw redirect("/");
    }

    const found = await serverApi(request)
      .resolve({ query: { q } })
      .catch((err: unknown) => {
        // The search page says what is wrong, and lets them try again.
        if (err instanceof ApiError && err.status !== 401) {
          throw redirect(`/search?q=${encodeURIComponent(q)}`);
        }

        throw err;
      });

    throw redirect(found.type === "user" ? found.user.path : found.track.path);
  });
