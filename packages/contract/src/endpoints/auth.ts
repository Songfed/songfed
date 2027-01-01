import { z } from "zod";

import * as s from "../schemas/index.ts";
import { text } from "../text.ts";
import type { Endpoint } from "./endpoint.ts";

export const authEndpoints = {
  register: {
    method: "POST",
    path: "/auth/register",
    auth: "none",
    tag: "Auth",
    summary: "Create an account and sign in",
    body: z.object({
      username: s.Username,
      email: z.email(text("errors.validEmail")).max(254),
      password: s.Password,
      displayName: z.string().trim().max(50).optional(),
      acceptTerms: z
        .boolean()
        .optional()
        .describe("Must be true when the instance has `hasTerms`. Show people the terms first."),
    }),
    response: s.Me,
    status: 201,
  },
  login: {
    method: "POST",
    path: "/auth/login",
    auth: "none",
    tag: "Auth",
    summary: "Sign in",
    body: z.object({
      login: z.string().trim().min(1, text("errors.enterLogin")).max(254),
      password: z.string().min(1, text("errors.enterPassword")).max(200),
    }),
    response: s.Me,
  },
  logout: { method: "POST", path: "/auth/logout", auth: "none", tag: "Auth", summary: "Sign out" },
  requestPasswordReset: {
    method: "POST",
    path: "/auth/password-reset",
    auth: "none",
    tag: "Auth",
    summary: "Email a reset link. Always 204, so that it does not reveal who has an account",
    body: z.object({ email: z.email(text("errors.validEmail")) }),
  },
  confirmPasswordReset: {
    method: "POST",
    path: "/auth/password-reset/confirm",
    auth: "none",
    tag: "Auth",
    summary: "Set a new password. The email links to /reset-password?token=… in the web UI",
    body: z.object({ token: z.string().min(1).max(200), password: s.Password }),
  },
  verifyEmail: {
    method: "POST",
    path: "/auth/verify-email",
    auth: "none",
    tag: "Auth",
    summary: "Confirm an email address. The email links to /verify-email?token=… in the web UI",
    body: z.object({ token: z.string().min(1).max(200) }),
  },
  resendVerification: {
    method: "POST",
    path: "/auth/verify-email/resend",
    auth: "required",
    tag: "Auth",
    summary: "Send the confirmation email again",
  },
} as const satisfies Record<string, Endpoint>;
