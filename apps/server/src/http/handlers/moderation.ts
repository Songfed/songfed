import * as servers from "../../services/domain-blocks.ts";
import * as serverLists from "../../services/domain-lists.ts";
import * as moderation from "../../services/moderation/index.ts";
import { type HandlersOf, HOUR } from "./types.ts";

export const moderationHandlers: HandlersOf<"moderation"> = {
  createReport: ({ app, viewer, body }) => {
    app.limiter.take(`report:${viewer.id}`, 20, HOUR);

    return moderation.createReport(app, viewer.id, body);
  },
  adminListReports: ({ app, query }) => moderation.listReports(app, query),
  adminUpdateReport: ({ app, params, body }) =>
    moderation.updateReport(app, params.id, body.status),
  adminSuspendUser: ({ app, viewer, params }) => moderation.suspend(app, viewer, params.ref),
  adminUnsuspendUser: ({ app, params }) => moderation.unsuspend(app, params.ref),
  adminListSuspendedUsers: ({ app, query }) => moderation.listSuspended(app, query),
  adminSetRole: ({ app, viewer, params, body }) =>
    moderation.setRole(app, viewer, params.ref, body.role),
  adminListDomainBlocks: ({ app }) => servers.listDomainBlocks(app),
  adminExportDomainBlocks: ({ app }) => serverLists.exportDomainBlocks(app),
  adminImportDomainBlocks: ({ app, body }) => serverLists.importDomainBlocks(app, body.csv),
  adminBlockDomain: ({ app, params, body }) => servers.blockDomain(app, params.domain, body.reason),
  adminUnblockDomain: ({ app, params }) => servers.unblockDomain(app, params.domain),
};
