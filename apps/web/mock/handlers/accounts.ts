import type { Profile } from "@app/contract";

import { type Handlers, signIn } from "../context.ts";
import { asMe, users as seedUsers } from "../data/people.ts";
import { Fail } from "../errors.ts";
import { db, newId } from "../state.ts";

export const accountsHandlers: Handlers = {
  register: (c) => {
    if (db.closed) {
      throw new Fail(403, "registration_closed", "This server isn't taking new accounts.");
    }

    const b = c.body as { username: string; email: string; password: string; displayName?: string };

    if (db.policies.has("terms") && !(c.body as { acceptTerms?: boolean }).acceptTerms) {
      throw new Fail(400, "validation_failed", "Agree to the terms.", {
        acceptTerms: "Agree to the terms.",
      });
    }

    if (db.users.some((u) => u.isLocal && u.username === b.username)) {
      throw new Fail(409, "conflict", "That username is taken.", {
        username: "That username is taken.",
      });
    }

    const u: Profile = {
      ...structuredClone(seedUsers.find((x) => x.username === "listener")!),
      id: newId(),
      username: b.username,
      handle: b.username,
      path: `/@${b.username}`,
      displayName: b.displayName || b.username,
      avatarUrl: null,
      bio: "",
      bioHtml: "",
      location: null,
      counts: { tracks: 0, playlists: 0, followers: 0, following: 0 },
      createdAt: new Date().toISOString(),
    };

    db.users.push(u);
    db.me.set(u.id, asMe(u, "user", { email: b.email, emailVerified: false }));
    db.passwords.set(u.id, b.password);

    return signIn(c, u);
  },
  login: (c) => {
    const b = c.body as { login: string; password: string };
    const u = db.users.find(
      (x) =>
        x.isLocal && (x.username === b.login.toLowerCase() || db.me.get(x.id)?.email === b.login),
    );

    if (!u || db.passwords.get(u.id) !== b.password) {
      throw new Fail(401, "invalid_credentials", "That username and password don't match.");
    }

    return signIn(c, u);
  },
  logout: (c) => {
    db.sessions.delete(c.token);
    c.setCookie("session=; Path=/; Max-Age=0");
  },
  requestPasswordReset: () => {},
  confirmPasswordReset: (c) => {
    if ((c.body as { token: string }).token !== "good") {
      throw new Fail(400, "validation_failed", "This link has expired. Ask for a new one.");
    }
  },
  verifyEmail: (c) => {
    if ((c.body as { token: string }).token !== "good") {
      throw new Fail(400, "validation_failed", "This link has expired.");
    }
  },
  resendVerification: () => {},
};
