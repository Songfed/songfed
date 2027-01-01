import { getInstance } from "../../services/instance.ts";
import { getEditablePolicy, removePolicy, setPolicy } from "../../services/policies.ts";
import { setLogo, updateSettings } from "../../services/settings.ts";
import { listTeam } from "../../services/team.ts";
import type { HandlersOf } from "./types.ts";

export const settingsHandlers: HandlersOf<"settings"> = {
  adminUpdateSettings: async ({ app, body }) => {
    await updateSettings(app, body);

    return getInstance(app);
  },
  adminSetLogo: async ({ app, file }) => {
    await setLogo(app, file);

    return getInstance(app);
  },
  adminDeleteLogo: async ({ app }) => {
    await setLogo(app, null);

    return getInstance(app);
  },
  adminGetPolicy: ({ app, params }) => getEditablePolicy(app, params.kind),
  adminSetPolicy: ({ app, params, body }) => setPolicy(app, params.kind, body.text),
  adminDeletePolicy: ({ app, params }) => removePolicy(app, params.kind),
  adminListTeam: ({ app }) => listTeam(app),
};
