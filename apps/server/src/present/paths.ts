import type { Config } from "../config.ts";
import type { UserRow } from "./rows.ts";

export const imageUrl = (config: Config, value: string | null) =>
  value === null || /^https?:/.test(value) ? value : `${config.origin}/media/${value}`;

export const handleOf = (user: Pick<UserRow, "username" | "domain">) =>
  user.domain ? `${user.username}@${user.domain}` : user.username;
export const userPath = (user: Pick<UserRow, "username" | "domain">) => `/@${handleOf(user)}`;
export const trackPath = (user: Pick<UserRow, "username" | "domain">, slug: string) =>
  `${userPath(user)}/${encodeURIComponent(slug)}`;
