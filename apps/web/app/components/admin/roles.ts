import type { TeamMember } from "~/lib/api/client";

export type Role = TeamMember["role"];

export const roles: Role[] = ["moderator", "admin"];
