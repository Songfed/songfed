import { getInstance } from "../../services/instance.ts";
import { getPolicy } from "../../services/policies.ts";
import type { HandlersOf } from "./types.ts";

export const instanceHandlers: HandlersOf<"instance"> = {
  getInstance: ({ app }) => getInstance(app),
  getPolicy: ({ app, params }) => getPolicy(app, params.kind),
};
