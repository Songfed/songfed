import type { Page } from "~/lib/api/client";

export type Next<T> = (cursor: string) => Promise<Page<T>>;
