import { z } from "zod";

import { Id, PageQuery } from "../schemas/index.ts";

export const id = z.object({ id: Id });
export const ref = z.object({
  ref: z.string().min(1).max(400).describe("User id, `alice`, or `bob@other.example`."),
});

export const listQuery = PageQuery.extend({
  tag: z.string().max(50).optional(),
  genre: z.string().max(50).optional(),
  scope: z.enum(["all", "local"]).default("all"),
});
