import type { Config } from "../config.ts";
import type { UserRow } from "./rows.ts";

/** Whether this names a file in our storage. Pictures of people elsewhere stay on their server. */
export const isStored = (file: string | null | undefined): file is string =>
  file !== null && file !== undefined && !/^https?:/.test(file);

export const imageUrl = (config: Config, value: string | null) =>
  isStored(value) ? `${config.origin}/media/${value}` : value;

/** The address of a local track's audio. */
export const audioUrl = (config: Config, trackId: string) =>
  `${config.origin}/media/tracks/${trackId}/audio.mp3`;

export const handleOf = (user: Pick<UserRow, "username" | "domain">) =>
  user.domain ? `${user.username}@${user.domain}` : user.username;
export const userPath = (user: Pick<UserRow, "username" | "domain">) => `/@${handleOf(user)}`;
export const trackPath = (user: Pick<UserRow, "username" | "domain">, slug: string) =>
  `${userPath(user)}/${encodeURIComponent(slug)}`;
