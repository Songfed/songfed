import { z } from "zod";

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
  getPolicy: {
    method: "GET",
    path: "/instance/policies/:kind",
    auth: "none",
    tag: "Instance",
    summary: "The privacy policy or the terms. 404 when the server has no terms",
    params: z.object({ kind: s.PolicyKind }),
    response: s.Policy,
  },
} as const satisfies Record<string, Endpoint>;
