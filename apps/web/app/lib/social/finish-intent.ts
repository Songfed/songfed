import { api } from "../api/client";
import { toastError } from "../toast";
import { flagCalls } from "./likes";
import type { Intent } from "./require-login";
import { flags, follows } from "./state";

/** After signing in, does what the person had pressed before. */
export async function finishIntent({ act }: Intent) {
  if (!act) {
    return;
  }

  try {
    if (act.kind === "follow") {
      const user = await api.follow({ params: { ref: act.handle } });

      follows.set(act.handle, user.viewer?.follow ?? "none");
    } else {
      await flagCalls[act.kind].on({ params: { id: act.id } });
      flags.set(`${act.kind}:${act.id}`, true);
    }
  } catch (err) {
    toastError(err);
  }
}
