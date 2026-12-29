import { useRouteLoaderData } from "react-router";

import type { Instance, Me } from "./api/client";

export type Theme = "system" | "light" | "dark";
export interface RootData {
  me: Me | null;
  instance: Instance;
  theme: Theme;
  origin: string;
  /** This browser had a track in the player on the last page. */
  hasPlayer: boolean;
}

export const useRoot = () => useRouteLoaderData("root") as RootData | undefined;
export const useMe = () => useRoot()?.me ?? null;
export const useInstance = () => useRoot()?.instance;
