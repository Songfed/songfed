import { api, type Playlist, type Track } from "../api/client";
import { toastError } from "../toast";
import { useRequireLogin } from "./require-login";
import { flags, useLocalChange } from "./state";

/** The calls that turn each thing on and off. */
export const flagCalls = {
  like: { on: api.like, off: api.unlike },
  repost: { on: api.repost, off: api.unrepost },
  set: { on: api.likePlaylist, off: api.unlikePlaylist },
};

export type FlagKind = keyof typeof flagCalls;

function useFlag(
  kind: FlagKind,
  { id, title, page }: { id: string; title: string; page?: Track },
  loaded: boolean,
  loadedCount: number,
) {
  const key = `${kind}:${id}`;
  const on = useLocalChange(flags, key) ?? loaded;
  const requireLogin = useRequireLogin();
  // The loader may already include our change; only count it when it does not.
  const count = Math.max(0, loadedCount + Number(on) - Number(loaded));
  const toggle = async () => {
    const to = kind === "repost" ? "repost" : "like";

    if (!requireLogin({ to, name: title }, { kind, id }, page)) {
      return;
    }

    const before = flags.get(key);

    flags.set(key, !on);

    try {
      await flagCalls[kind][on ? "off" : "on"]({ params: { id } });
    } catch (err) {
      flags.set(key, before);
      toastError(err);
    }
  };

  return { on, count, toggle };
}

export const useLike = (t: Track) =>
  useFlag("like", { ...t, page: t }, t.viewer?.liked ?? false, t.counts.likes);
export const useRepost = (t: Track) =>
  useFlag("repost", { ...t, page: t }, t.viewer?.reposted ?? false, t.counts.reposts);
export const useLikePlaylist = (p: Playlist) =>
  useFlag("set", p, p.viewer?.liked ?? false, p.likes);
