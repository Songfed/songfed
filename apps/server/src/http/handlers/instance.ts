import { getInstance } from "../../services/instance.ts";
import type { HandlersOf } from "./types.ts";

export const instanceHandlers: HandlersOf<"instance"> = {
  getInstance: ({ app }) => getInstance(app),
};
