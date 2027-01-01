import type { Me } from "@app/contract";

import { type Context, type Handlers, storeFile } from "../context.ts";
import { HOST, html } from "../data/shared.ts";
import { Fail } from "../errors.ts";
import { db, findUser } from "../state.ts";
import { paged, showMe, showTrack } from "../views.ts";

const checkPassword = (c: Context, given: string, field = "password") => {
  if (db.passwords.get(c.me!.id) !== given) {
    throw new Fail(400, "validation_failed", "Check the highlighted fields.", {
      [field]: "That isn't your password.",
    });
  }
};

export const meHandlers: Handlers = {
  getMe: (c) => showMe(c.me!),
  updateMe: (c) => {
    const u = findUser(c.me!.id);
    const b = c.body as Partial<Me>;
    const { defaultLicense, language, links, ...p } = b;
    const marks = new Map(u.links.map((link) => [link.url, link.verifiedAt]));

    Object.assign(u, p);

    if (links) {
      u.links = links.map((l) => ({ ...l, verifiedAt: marks.get(l.url) ?? null }));
    }

    if (p.displayName === "") {
      u.displayName = u.username;
    }

    if (p.bio !== undefined) {
      u.bioHtml = p.bio ? html(p.bio) : "";
    }

    if (defaultLicense) {
      db.me.get(u.id)!.defaultLicense = defaultLicense;
    }

    if (language !== undefined) {
      db.me.get(u.id)!.language = language;
    }

    return showMe(u);
  },
  setAvatar: (c) => {
    findUser(c.me!.id).avatarUrl = storeFile(c);

    return showMe(c.me!);
  },
  deleteAvatar: (c) => {
    findUser(c.me!.id).avatarUrl = null;

    return showMe(c.me!);
  },
  setBanner: (c) => {
    findUser(c.me!.id).bannerUrl = storeFile(c);

    return showMe(c.me!);
  },
  deleteBanner: (c) => {
    findUser(c.me!.id).bannerUrl = null;

    return showMe(c.me!);
  },
  changePassword: (c) => {
    const b = c.body as { currentPassword: string; newPassword: string };

    checkPassword(c, b.currentPassword, "currentPassword");
    db.passwords.set(c.me!.id, b.newPassword);
  },
  changeEmail: (c) => {
    const b = c.body as { password: string; email: string };

    checkPassword(c, b.password);
    Object.assign(db.me.get(c.me!.id)!, { email: b.email, emailVerified: false });

    return showMe(c.me!);
  },
  deleteMe: (c) => {
    checkPassword(c, (c.body as { password: string }).password);
    db.users = db.users.filter((u) => u.id !== c.me!.id);
    db.tracks = db.tracks.filter((t) => t.user.id !== c.me!.id);
    db.sessions.delete(c.token);
    c.setCookie("session=; Path=/; Max-Age=0");
  },
  exportFollows: (c) => ({
    csv: [
      "Account address,Show boosts,Notify on new posts,Languages",
      ...[...(db.follows.get(c.me!.id)?.keys() ?? [])].map((u) => {
        const { username, domain } = findUser(u);

        return `${username}@${domain ?? HOST},true,false,`;
      }),
      "",
    ].join("\n"),
  }),
  importFollows: (c) => {
    const lines = (c.body as { csv: string }).csv.split("\n").filter((line) => line.includes("@"));

    if (!lines.length) {
      throw new Fail(400, "validation_failed", "This file has no accounts.", {
        csv: "This file has no accounts.",
      });
    }

    db.followImport = { waiting: lines.length, failed: [] };
    setTimeout(() => {
      db.followImport = { waiting: 0, failed: ["gone@closed.example"] };
    }, 1500);

    return db.followImport;
  },
  getFollowImport: () => db.followImport,
  getHistory: (c) =>
    paged(
      (db.history.get(c.me!.id) ?? []).flatMap((h) => {
        const t = db.tracks.find((x) => x.id === h.id);

        return t ? [{ playedAt: h.at, track: showTrack(c.me)(t) }] : [];
      }),
      c.query,
    ),
  clearHistory: (c) => {
    db.history.delete(c.me!.id);
  },
  listNotifications: (c) => paged(db.notifications.get(c.me!.id) ?? [], c.query),
  markNotificationsRead: (c) => {
    db.notifications.set(
      c.me!.id,
      (db.notifications.get(c.me!.id) ?? []).map((n) => ({ ...n, read: true })),
    );
  },
};
