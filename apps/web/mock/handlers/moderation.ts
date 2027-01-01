import type { Me, Report } from "@app/contract";

import type { Handlers } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { missing } from "../errors.ts";
import { db, findUser, newId } from "../state.ts";
import { paged } from "../views.ts";

export const moderationHandlers: Handlers = {
  createReport: (c) => {
    const b = c.body as {
      targetType: Report["targetType"];
      targetId: string;
      reason: string;
      details: string;
    };
    const t = db.tracks.find((x) => x.id === b.targetId) ?? null;
    const k = db.comments.find((x) => x.id === b.targetId) ?? null;
    const u = db.users.find((x) => x.id === b.targetId) ?? null;
    const r: Report = {
      id: newId(),
      reporter: publicUser(c.me!),
      targetType: b.targetType,
      targetUser: u ? publicUser(u) : (t?.user ?? k?.user ?? null),
      track: t,
      comment: k,
      reason: b.reason,
      details: b.details,
      status: "open",
      createdAt: new Date().toISOString(),
    };

    db.reports.unshift(r);

    return { id: r.id };
  },
  adminListReports: (c) =>
    paged(
      db.reports.filter((r) => r.status === (c.query as { status: string }).status),
      c.query,
    ),
  adminUpdateReport: (c) => {
    const r = db.reports.find((x) => x.id === c.params.id);

    if (!r) {
      throw missing();
    }

    r.status = (c.body as { status: Report["status"] }).status;

    return r;
  },
  adminSuspendUser: (c) => {
    const u = findUser(c.params.ref!);

    db.suspended = [publicUser(u), ...db.suspended.filter((x) => x.id !== u.id)];
  },
  adminUnsuspendUser: (c) => {
    const u = findUser(c.params.ref!);

    db.suspended = db.suspended.filter((x) => x.id !== u.id);
  },
  adminListSuspendedUsers: (c) => paged(db.suspended, c.query),
  adminSetRole: (c) => {
    const account = db.me.get(findUser(c.params.ref!).id);

    if (!account) {
      throw missing("That account");
    }

    account.role = (c.body as Pick<Me, "role">).role;
  },
  adminListDomainBlocks: () => ({ items: db.blocksDomains }),
  adminExportDomainBlocks: () => ({
    csv: ["#domain,#severity", ...db.blocksDomains.map((b) => `${b.domain},suspend`), ""].join(
      "\n",
    ),
  }),
  adminImportDomainBlocks: (c) => {
    const rows = (c.body as { csv: string }).csv
      .split("\n")
      .slice(1)
      .filter(Boolean)
      .map((line) => line.split(","));
    const added = rows.filter(
      ([domain, severity]) =>
        severity === "suspend" && !db.blocksDomains.some((b) => b.domain === domain),
    );
    const createdAt = new Date().toISOString();

    db.blocksDomains.push(...added.map(([domain]) => ({ domain: domain!, reason: "", createdAt })));

    return { added: added.length, known: 0, skipped: rows.length - added.length };
  },
  adminBlockDomain: (c) => {
    const b = {
      domain: c.params.domain!,
      reason: (c.body as { reason: string }).reason,
      createdAt: new Date().toISOString(),
    };

    db.blocksDomains = [b, ...db.blocksDomains.filter((x) => x.domain !== b.domain)];

    return b;
  },
  adminUnblockDomain: (c) => {
    db.blocksDomains = db.blocksDomains.filter((x) => x.domain !== c.params.domain);
  },
};
