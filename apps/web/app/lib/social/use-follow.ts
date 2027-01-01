import { t } from "~/lib/i18n";

import { api, type Profile } from "../api/client";
import { toast, toastError } from "../toast";
import { useRequireLogin } from "./require-login";
import { countFollow, follows, useLocalChange } from "./state";

/** What a follow becomes until the server answers. */
const expected = (user: Profile) =>
  user.requiresFollowApproval || !user.isLocal ? "requested" : "following";

export function useFollow(user: Profile) {
  const { handle, displayName } = user;
  const loaded = user.viewer?.follow ?? "none";
  const state = useLocalChange(follows, handle) ?? loaded;
  const requireLogin = useRequireLogin();
  const change = Number(state === "following") - Number(loaded === "following");
  const followers = Math.max(0, user.counts.followers + change);

  const toggle = async () => {
    if (!requireLogin({ to: "follow", name: displayName }, { kind: "follow", handle }, user)) {
      return;
    }

    const before = follows.get(handle);
    const following = state === "none";

    follows.set(handle, following ? expected(user) : "none");

    try {
      const call = following ? api.follow : api.unfollow;
      const follow = (await call({ params: { ref: handle } })).viewer?.follow ?? "none";

      follows.set(handle, follow);

      if (follow === "following") {
        countFollow();
      }

      if (follow === "requested" && user.requiresFollowApproval) {
        toast(t("people.requestSent", { name: displayName }));
      }
    } catch (err) {
      follows.set(handle, before);
      toastError(err);
    }
  };

  return { state, followers, toggle };
}
