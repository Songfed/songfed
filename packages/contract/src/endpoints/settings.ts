import { z } from "zod";

import * as s from "../schemas/index.ts";
import type { Endpoint } from "./endpoint.ts";

export const settingsEndpoints = {
  adminUpdateSettings: {
    method: "PATCH",
    path: "/admin/settings",
    auth: "admin",
    tag: "Server settings",
    summary: "Change the server's name, description, contact, language, colour or sign-ups",
    body: s.InstanceSettings.partial(),
    response: s.Instance,
  },
  adminSetLogo: {
    method: "PUT",
    path: "/admin/logo",
    auth: "admin",
    tag: "Server settings",
    summary: "Upload the server's logo. SVG works too",
    upload: "image",
    response: s.Instance,
  },
  adminDeleteLogo: {
    method: "DELETE",
    path: "/admin/logo",
    auth: "admin",
    tag: "Server settings",
    summary: "Go back to the standard logo",
    response: s.Instance,
  },
  adminGetPolicy: {
    method: "GET",
    path: "/admin/policies/:kind",
    auth: "admin",
    tag: "Server settings",
    summary: "The privacy policy or the terms as Markdown, or the standard text to start from",
    params: z.object({ kind: s.PolicyKind }),
    response: s.EditablePolicy,
  },
  adminSetPolicy: {
    method: "PUT",
    path: "/admin/policies/:kind",
    auth: "admin",
    tag: "Server settings",
    summary: "Publish a text of your own",
    params: z.object({ kind: s.PolicyKind }),
    body: s.PolicyText,
    response: s.EditablePolicy,
  },
  adminDeletePolicy: {
    method: "DELETE",
    path: "/admin/policies/:kind",
    auth: "admin",
    tag: "Server settings",
    summary: "Go back to the standard privacy policy, or to having no terms",
    params: z.object({ kind: s.PolicyKind }),
    response: s.EditablePolicy,
  },
  adminListTeam: {
    method: "GET",
    path: "/admin/team",
    auth: "admin",
    tag: "Server settings",
    summary: "Admins and moderators",
    response: z.object({ items: z.array(s.TeamMember) }),
  },
} as const satisfies Record<string, Endpoint>;
