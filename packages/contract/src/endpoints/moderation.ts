import { z } from "zod";

import * as s from "../schemas/index.ts";
import type { Endpoint } from "./endpoint.ts";
import { id, ref } from "./params.ts";

export const moderationEndpoints = {
  createReport: {
    method: "POST",
    path: "/reports",
    auth: "required",
    tag: "Moderation",
    summary: "Report a user, track or comment to the moderators",
    body: s.ReportCreate,
    status: 201,
    response: z.object({ id: s.Id }),
  },
  adminListReports: {
    method: "GET",
    path: "/admin/reports",
    auth: "moderator",
    tag: "Moderation",
    summary: "Reports, newest first",
    query: s.PageQuery.extend({
      status: z.enum(["open", "resolved", "dismissed"]).default("open"),
    }),
    response: s.page(s.Report),
  },
  adminUpdateReport: {
    method: "PATCH",
    path: "/admin/reports/:id",
    auth: "moderator",
    tag: "Moderation",
    summary: "Resolve or dismiss",
    params: id,
    body: z.object({ status: z.enum(["open", "resolved", "dismissed"]) }),
    response: s.Report,
  },
  adminSuspendUser: {
    method: "PUT",
    path: "/admin/users/:ref/suspension",
    auth: "moderator",
    tag: "Moderation",
    summary: "Suspend a local or remote account: hides its content and ends its sessions",
    params: ref,
  },
  adminUnsuspendUser: {
    method: "DELETE",
    path: "/admin/users/:ref/suspension",
    auth: "moderator",
    tag: "Moderation",
    summary: "Lift a suspension",
    params: ref,
  },
  adminListSuspendedUsers: {
    method: "GET",
    path: "/admin/suspensions",
    auth: "moderator",
    tag: "Moderation",
    summary: "Suspended accounts, newest first. Leaves out those hidden by a server block",
    query: s.PageQuery,
    response: s.page(s.User),
  },
  adminSetRole: {
    method: "PUT",
    path: "/admin/users/:ref/role",
    auth: "admin",
    tag: "Moderation",
    summary: "Change a local account's role",
    params: ref,
    body: z.object({ role: z.enum(["user", "moderator", "admin"]) }),
  },
  adminListDomainBlocks: {
    method: "GET",
    path: "/admin/domain-blocks",
    auth: "moderator",
    tag: "Moderation",
    summary: "Blocked servers",
    response: z.object({ items: z.array(s.DomainBlock) }),
  },
  adminExportDomainBlocks: {
    method: "GET",
    path: "/admin/domain-blocks/export",
    auth: "admin",
    tag: "Moderation",
    summary: "Blocked servers, as a CSV file that Mastodon can import",
    response: z.object({ csv: z.string() }),
  },
  adminImportDomainBlocks: {
    method: "POST",
    path: "/admin/domain-blocks/import",
    auth: "admin",
    tag: "Moderation",
    summary: "Block every server in a CSV file from Mastodon. Leaves out those it only limits",
    body: z.object({ csv: z.string().min(1) }),
    response: z.object({
      added: z.number().int(),
      known: z.number().int().describe("Blocked already."),
      skipped: z.number().int().describe("Limited but not blocked in the file, or not a domain."),
    }),
  },
  adminBlockDomain: {
    method: "PUT",
    path: "/admin/domain-blocks/:domain",
    auth: "admin",
    tag: "Moderation",
    summary: "Block a server and hide its content",
    params: z.object({
      domain: z
        .string()
        .toLowerCase()
        .regex(/^[a-z0-9.:-]{1,253}$/),
    }),
    body: z.object({ reason: z.string().trim().max(500).default("") }),
    response: s.DomainBlock,
  },
  adminUnblockDomain: {
    method: "DELETE",
    path: "/admin/domain-blocks/:domain",
    auth: "admin",
    tag: "Moderation",
    summary: "Unblock a server",
    params: z.object({ domain: z.string().toLowerCase().max(253) }),
  },
} as const satisfies Record<string, Endpoint>;
