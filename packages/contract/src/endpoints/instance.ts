import * as s from "../schemas/index.ts";
import type { Endpoint } from "./endpoint.ts";

export const instanceEndpoints = {
  getInstance: {
    method: "GET",
    path: "/instance",
    auth: "none",
    tag: "Instance",
    summary: "Name, limits and whether registration is open",
    response: s.Instance,
  },
} as const satisfies Record<string, Endpoint>;
