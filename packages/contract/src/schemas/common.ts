import { z } from "zod";

// Primitives

export const Id = z.uuid().describe("Opaque id (UUID).");
export const Timestamp = z.iso.datetime().describe("ISO 8601, UTC.");

export const Visibility = z
  .enum(["public", "unlisted", "private"])
  .describe(
    "public: listed and federated. unlisted: anyone with the link. private: only the owner.",
  );
export const License = z.enum([
  "all-rights-reserved",
  "cc0",
  "cc-by",
  "cc-by-sa",
  "cc-by-nc",
  "cc-by-nc-sa",
  "cc-by-nd",
  "cc-by-nc-nd",
]);

// Errors and pages

export const ErrorCode = z.enum([
  "validation_failed", // 400, see `fields`
  "unauthorized", // 401, not signed in
  "invalid_credentials", // 401, login failed
  "forbidden", // 403
  "registration_closed", // 403
  "not_found", // 404
  "conflict", // 409
  "payload_too_large", // 413
  "unsupported_media_type", // 415
  "rate_limited", // 429, see the Retry-After header
  "remote_unavailable", // 502, the other server did not answer usefully
  "internal", // 500
]);

export const ApiError = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string().describe("Safe to show to a person."),
    fields: z
      .record(z.string(), z.string())
      .optional()
      .describe("One message per invalid field, keyed by dotted path."),
  }),
});

export const PageQuery = z.object({
  cursor: z.string().max(200).optional().describe("`nextCursor` of the previous page."),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export type ApiError = z.infer<typeof ApiError>;
export type ErrorCode = z.infer<typeof ErrorCode>;
export type Visibility = z.infer<typeof Visibility>;
export type License = z.infer<typeof License>;
export type Page<T> = { items: T[]; nextCursor: string | null };
