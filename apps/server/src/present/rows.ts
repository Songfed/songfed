import { getTableColumns } from "drizzle-orm";

import { type comments, type playlists, tracks, users } from "../db/schema/index.ts";

export type UserRow = typeof users.$inferSelect;
export type TrackRow = Omit<typeof tracks.$inferSelect, "search">;
export type CommentRow = typeof comments.$inferSelect;
export type PlaylistRow = typeof playlists.$inferSelect;
export type ViewerId = string | null;

// Every column but the search index, which nobody reads.
const { search: _search, ...trackColumns } = getTableColumns(tracks);

export { trackColumns };

/** `db.select(trackWithUser).from(tracks).innerJoin(users, …)` */
export const trackWithUser = { track: trackColumns, user: users };
export type TrackWithUser = { track: TrackRow; user: UserRow };
