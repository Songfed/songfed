import type { Client } from "@app/contract";
import { data, redirect } from "react-router";

import { ApiError, createApi } from "./client";

const origin = () => (process.env.API_ORIGIN ?? "http://127.0.0.1:3000").replace(/\/$/, "");

/** API client for loaders. Forwards the visitor's cookie, address and language, nothing else. */
export function serverApi(request: Request): Client {
  const headers: Record<string, string> = {};

  for (const name of ["cookie", "accept-language", "x-forwarded-for", "x-request-id"]) {
    const value = request.headers.get(name);

    if (value) {
      headers[name] = value;
    }
  }

  return createApi({ base: origin(), headers, timeout: 15_000 });
}

/** The same request from nobody: what everyone may see, whoever is signed in. */
export function anonymous(request: Request): Request {
  const headers = new Headers(request.headers);

  headers.delete("cookie");

  return new Request(request.url, { headers, signal: request.signal });
}

/** Run loader work, turning API failures into the right page: 401 to login, 404 to not found. */
export async function load<T>(request: Request, work: (api: Client) => Promise<T>): Promise<T> {
  try {
    return await work(serverApi(request));
  } catch (err) {
    if (!(err instanceof ApiError)) {
      throw err;
    }

    if (err.status === 401) {
      const url = new URL(request.url);

      throw redirect(
        `/login?next=${encodeURIComponent(url.pathname.replace(/(\/_)?\.data$/, "") + url.search.replace(/[?&]_routes=[^&]*/, ""))}`,
      );
    }

    throw data({ message: err.message, code: err.code }, { status: err.status || 503 });
  }
}

/** The part after "@" in the URL, or a 404 for anything that is not a handle. */
export function handleParam(value: string | undefined): string {
  if (!value?.startsWith("@") || value.length < 2) {
    throw data({ message: "Not found" }, { status: 404 });
  }

  return value.slice(1).toLowerCase();
}
