import { t } from "@app/i18n/node";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

import type { App } from "../app.ts";
import { AppError } from "../lib/errors.ts";
import { readSession, SESSION_SECONDS, type Viewer } from "../services/auth/sessions.ts";

const COOKIE = "session";

/** Who asks, from the cookie. */
export async function getViewer(
  app: App,
  c: Context,
): Promise<{ viewer: Viewer | null; token: string }> {
  const token = getCookie(c, COOKIE) ?? "";
  const session = token ? await readSession(app, token) : null;

  if (session?.renewed) {
    writeSession(app, c, token);
  }

  return { viewer: session?.viewer ?? null, token };
}

export function writeSession(app: App, c: Context, token: string | null) {
  const options = {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: app.config.secure,
  } as const;

  if (token) {
    setCookie(c, COOKIE, token, { ...options, maxAge: SESSION_SECONDS });
  } else {
    deleteCookie(c, COOKIE, options);
  }
}

export function authorize(needed: "required" | "moderator" | "admin", viewer: Viewer | null) {
  if (!viewer) {
    throw new AppError("unauthorized", t("errors.signIn"));
  }

  if (
    (needed === "moderator" && !viewer.isModerator) ||
    (needed === "admin" && viewer.role !== "admin")
  ) {
    throw new AppError("forbidden", t("errors.noPermission"));
  }
}
