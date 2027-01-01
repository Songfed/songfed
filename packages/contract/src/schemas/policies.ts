import { z } from "zod";

import { text } from "../text.ts";

export const PolicyKind = z.enum(["privacy", "terms"]);

/** A text that everyone can read. */
export const Policy = z.object({
  kind: PolicyKind,
  html: z.string().describe("Safe to show as it is. Headings start at `h2`."),
  updatedAt: z
    .string()
    .nullable()
    .describe("When an admin last changed it. null for the standard text."),
});

/** The same text for the admin who edits it. */
export const EditablePolicy = z.object({
  kind: PolicyKind,
  text: z.string().describe("Markdown. The standard text when `updatedAt` is null."),
  updatedAt: z.string().nullable(),
});

export const PolicyText = z.object({
  text: z
    .string()
    .trim()
    .min(1, text("errors.policyEmpty"))
    .max(100_000)
    .describe("Markdown. HTML in it is left out, except for simple formatting."),
});

export type PolicyKind = z.infer<typeof PolicyKind>;
export type Policy = z.infer<typeof Policy>;
export type EditablePolicy = z.infer<typeof EditablePolicy>;
