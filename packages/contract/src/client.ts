import type { z } from "zod";

import {
  API_PREFIX,
  type Endpoint,
  type EndpointName,
  type Endpoints,
  endpoints,
} from "./endpoints/index.ts";
import type { ErrorCode } from "./schemas/index.ts";

type Part<E, K extends "params" | "query" | "body"> = E extends {
  [P in K]: infer S extends z.ZodType;
}
  ? Record<never, never> extends z.input<S>
    ? { [P in K]?: z.input<S> }
    : { [P in K]: z.input<S> }
  : unknown;
type UploadPart<E> = E extends { upload: string } ? { file: Blob } : unknown;
type Input<E> = Part<E, "params"> & Part<E, "query"> & Part<E, "body"> & UploadPart<E>;
export type Output<E> = E extends { response: infer S extends z.ZodType } ? z.output<S> : void;
export type RequestOptions = { signal?: AbortSignal; headers?: Record<string, string> };

export type Client = {
  [K in EndpointName]: Record<never, never> extends Input<Endpoints[K]>
    ? (input?: Input<Endpoints[K]>, options?: RequestOptions) => Promise<Output<Endpoints[K]>>
    : (input: Input<Endpoints[K]>, options?: RequestOptions) => Promise<Output<Endpoints[K]>>;
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fields: Record<string, string>;
  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** The URL of an endpoint, e.g. for an XMLHttpRequest that reports upload progress. */
export function endpointUrl(
  name: EndpointName,
  input: { params?: Record<string, unknown>; query?: Record<string, unknown> } = {},
  baseUrl = "",
): string {
  const path = endpoints[name].path.replace(/:(\w+)/g, (_, key: string) =>
    encodeURIComponent(String(input.params?.[key] ?? "")),
  );
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(input.query ?? {})) {
    if (value !== undefined && value !== null) {
      query.set(key, String(value));
    }
  }

  const search = query.size > 0 ? `?${query}` : "";

  return `${baseUrl}${API_PREFIX}${path}${search}`;
}

/**
 * A typed client. In the browser: `createClient()`. During server rendering:
 * `createClient({ baseUrl: "http://server:3000", headers: { cookie } })`.
 */
export function createClient(
  config: { baseUrl?: string; headers?: Record<string, string>; fetch?: typeof fetch } = {},
): Client {
  const call = async (
    name: EndpointName,
    input: Record<string, never> = {},
    options: RequestOptions = {},
  ) => {
    const endpoint: Endpoint = endpoints[name];
    const { params, query, body, file } = input as {
      params?: Record<string, unknown>;
      query?: Record<string, unknown>;
      body?: unknown;
      file?: Blob;
    };
    const headers: Record<string, string> = {
      accept: "application/json",
      ...config.headers,
      ...options.headers,
    };
    let payload: BodyInit | undefined;

    if (endpoint.upload && file) {
      headers["content-type"] = file.type || "application/octet-stream";
      payload = file;
    } else if (endpoint.body) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body ?? {});
    }

    const response = await (config.fetch ?? fetch)(
      endpointUrl(name, { params, query }, config.baseUrl),
      {
        method: endpoint.method,
        headers,
        body: payload,
        signal: options.signal,
        credentials: "include",
      },
    );

    if (response.status === 204) {
      return undefined;
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const error = data?.error;

      throw new ApiClientError(
        response.status,
        error?.code ?? "internal",
        error?.message ?? "Something went wrong. Try again.",
        error?.fields,
      );
    }

    return data;
  };

  return new Proxy({} as Client, {
    get: (_, name: string) =>
      name in endpoints
        ? (input: never, options: RequestOptions) => call(name as EndpointName, input, options)
        : undefined,
  });
}
