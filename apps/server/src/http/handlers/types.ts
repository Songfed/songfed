import type { EndpointGroups, EndpointName, Endpoints } from "@app/contract";
import type { z } from "zod";

import type { App } from "../../app.ts";
import type * as auth from "../../services/auth/index.ts";

type Part<E, K extends string> = E extends { [P in K]: infer S extends z.ZodType }
  ? z.output<S>
  : undefined;
type HasViewer<E> = E extends { auth: "none" | "optional" } ? auth.Viewer | null : auth.Viewer;
type Result<E> = E extends { response: infer S extends z.ZodType } ? z.input<S> : unknown;

export type Input<E> = {
  app: App;
  viewer: HasViewer<E>;
  params: Part<E, "params">;
  query: Part<E, "query">;
  body: Part<E, "body">;
  /** Temporary path of the uploaded file. */
  file: E extends { upload: string } ? string : undefined;
  ip: string;
  listener: string;
  /** The session token of the request, or "". */
  token: string;
  setSession: (token: string | null) => void;
};

export type Handlers = {
  [K in EndpointName]: (input: Input<Endpoints[K]>) => Promise<Result<Endpoints[K]>>;
};

/** The handlers of one group of endpoints, see `packages/contract/src/endpoints`. */
export type HandlersOf<G extends keyof EndpointGroups> = Pick<
  Handlers,
  Extract<keyof EndpointGroups[G], EndpointName>
>;

/** Seconds, for rate limits. */
export const HOUR = 3600;
