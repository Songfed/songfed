import * as auth from "../../services/auth/index.ts";
import * as lists from "../../services/follow-lists.ts";
import { clearHistory } from "../../services/history.ts";
import * as notifications from "../../services/notifications.ts";
import * as social from "../../services/social/index.ts";
import * as tracks from "../../services/tracks/index.ts";
import * as users from "../../services/users/index.ts";
import { type HandlersOf, HOUR } from "./types.ts";

export const meHandlers: HandlersOf<"me"> = {
  getMe: ({ app, viewer }) => users.getMe(app, viewer.id),
  updateMe: ({ app, viewer, body }) => users.updateMe(app, viewer.id, body),
  setAvatar: ({ app, viewer, file }) => users.setProfileImage(app, viewer.id, "avatar", file),
  deleteAvatar: ({ app, viewer }) => users.setProfileImage(app, viewer.id, "avatar", null),
  setBanner: ({ app, viewer, file }) => users.setProfileImage(app, viewer.id, "banner", file),
  deleteBanner: ({ app, viewer }) => users.setProfileImage(app, viewer.id, "banner", null),
  changePassword: ({ app, viewer, body, token }) => {
    app.limiter.take(`password:${viewer.id}`, 10, HOUR);

    return auth.changePassword(app, viewer.id, body.currentPassword, body.newPassword, token);
  },
  changeEmail: async ({ app, viewer, body }) => {
    app.limiter.take(`password:${viewer.id}`, 10, HOUR);
    await auth.changeEmail(app, viewer.id, body.password, body.email);

    return users.getMe(app, viewer.id);
  },
  deleteMe: async ({ app, viewer, body, setSession }) => {
    app.limiter.take(`password:${viewer.id}`, 10, HOUR);
    await users.deleteMe(app, viewer.id, body.password);
    setSession(null);
  },
  getHistory: ({ app, viewer, query }) => tracks.listHistory(app, viewer.id, query),
  clearHistory: ({ app, viewer }) => clearHistory(app, viewer.id),
  getStatistics: ({ app, viewer, query }) => tracks.getStatistics(app, viewer.id, query),
  exportFollows: ({ app, viewer }) => lists.exportFollows(app, viewer.id),
  importFollows: ({ app, viewer, body }) => {
    app.limiter.take(`import:${viewer.id}`, 5, 24 * HOUR);

    return lists.importFollows(app, viewer.id, body.csv);
  },
  getFollowImport: ({ app, viewer }) => lists.followImport(app, viewer.id),
  listFollowRequests: ({ app, viewer, query }) => users.listFollowRequests(app, viewer.id, query),
  acceptFollowRequest: ({ app, viewer, params }) =>
    social.answerFollowRequest(app, viewer.id, params.ref, true),
  rejectFollowRequest: ({ app, viewer, params }) =>
    social.answerFollowRequest(app, viewer.id, params.ref, false),
  listBlocks: ({ app, viewer, query }) => users.listBlocks(app, viewer.id, query),
  listMutes: ({ app, viewer, query }) => users.listMutes(app, viewer.id, query),
  listNotifications: ({ app, viewer, query }) =>
    notifications.listNotifications(app, viewer.id, query),
  markNotificationsRead: ({ app, viewer }) => notifications.markRead(app, viewer.id),
};
