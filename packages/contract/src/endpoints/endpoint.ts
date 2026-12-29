import type { z } from "zod";

/**
 * auth: "none" works the same for everyone, "optional" adds `viewer` data when
 * signed in, "required" answers 401 when signed out, "moderator" and "admin"
 * also check the role.
 */
export type Auth = "none" | "optional" | "required" | "moderator" | "admin";
export type Endpoint = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Needs a confirmed email address, on servers that send email. */
  confirmed?: true;
  /** Relative to /api/v1. */
  path: `/${string}`;
  auth: Auth;
  tag: string;
  summary: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  /** JSON body. */
  body?: z.ZodType;
  /** The request body is the file itself, with its own Content-Type. */
  upload?: "audio" | "image";
  /** Absent means 204 with no body. */
  response?: z.ZodType;
  status?: 200 | 201 | 202;
};
