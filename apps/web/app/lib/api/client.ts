import type { Client, ErrorCode, RequestOptions, Track } from "@app/contract";
import table from "virtual:endpoints";

import { t } from "~/lib/i18n";

export type * from "@app/contract";

const PREFIX = "/api/v1";

/** `code` is "offline" when no answer came back at all. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "offline";
  readonly fields: Record<string, string>;
  constructor(
    status: number,
    code: ErrorCode | "offline",
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function toApiError(status: number, body: unknown): ApiError {
  const e = (
    body as {
      error?: { code?: ErrorCode; message?: string; fields?: Record<string, string> };
    } | null
  )?.error;

  if (e?.message) {
    return new ApiError(status, e.code ?? "internal", e.message, e.fields);
  }

  if (status === 0) {
    return new ApiError(0, "offline", t("connection.offline"));
  }

  if (status === 429) {
    return new ApiError(status, "rate_limited", t("connection.tooMany"));
  }

  if (status === 413) {
    return new ApiError(status, "payload_too_large", t("connection.tooLarge"));
  }

  return new ApiError(status, "internal", t("connection.broken"));
}

export function endpointUrl(
  name: keyof Client,
  input: { params?: object; query?: object } = {},
  base = "",
): string {
  const path = table[name]![1].replace(/:(\w+)/g, (_, key: string) =>
    encodeURIComponent(String((input.params as Record<string, unknown>)?.[key] ?? "")),
  );
  const query = new URLSearchParams();

  for (const [k, v] of Object.entries(input.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") {
      query.set(k, String(v));
    }
  }

  return `${base}${PREFIX}${path}${query.size ? `?${query}` : ""}`;
}

type Input = { params?: object; query?: object; body?: unknown; file?: Blob };

/** Same typed surface as the contract's own client, without shipping its schemas. */
export function createApi(
  config: { base?: string; headers?: Record<string, string>; timeout?: number } = {},
): Client {
  const call = async (name: keyof Client, input: Input = {}, options: RequestOptions = {}) => {
    const [method, , kind] = table[name]!;
    const headers: Record<string, string> = {
      accept: "application/json",
      ...config.headers,
      ...options.headers,
    };
    let body: BodyInit | undefined;

    if (kind === "file" && input.file) {
      headers["content-type"] = input.file.type || "application/octet-stream";
      body = input.file;
    }

    if (kind === "json") {
      headers["content-type"] = "application/json";
      body = JSON.stringify(input.body ?? {});
    }

    let res: Response;

    try {
      res = await fetch(endpointUrl(name, input, config.base), {
        method,
        headers,
        body,
        credentials: "same-origin",
        // Lets a delete finish when the page closes right after it.
        keepalive: method === "DELETE" && !config.base,
        signal:
          options.signal ?? (config.timeout ? AbortSignal.timeout(config.timeout) : undefined),
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        throw err;
      }

      throw toApiError(0, null);
    }

    if (res.status === 204) {
      return undefined;
    }

    const data: unknown = await res.json().catch(() => null);

    if (!res.ok) {
      throw toApiError(res.status, data);
    }

    if (data === null) {
      throw toApiError(502, null);
    }

    return data;
  };

  return new Proxy({} as Client, {
    get: (_, name) =>
      typeof name === "string" && name in table
        ? (input: Input, options: RequestOptions) => call(name as keyof Client, input, options)
        : undefined,
  });
}

/** For event handlers and effects. The cookie travels because it is the same origin. */
export const api = createApi();

/** Upload with progress, which fetch cannot report. */
export function uploadAudio(
  file: File,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<Track> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", endpointUrl("uploadTrack", { query: { filename: file.name.slice(-255) } }));
    xhr.responseType = "json";
    xhr.setRequestHeader("accept", "application/json");
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(e.loaded / e.total);
      }
    };
    xhr.onload = () =>
      xhr.status < 300 && xhr.response
        ? resolve(xhr.response as Track)
        : reject(toApiError(xhr.status, xhr.response));
    xhr.onerror = () => reject(toApiError(0, null));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}
