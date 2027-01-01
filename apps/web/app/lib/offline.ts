import { useEffect } from "react";

interface Manifest {
  routes: Record<string, { module: string; imports?: string[] } | undefined>;
}

/**
 * Fetches the code of every page once the first one has settled. A page whose code never
 * arrived can only be opened by loading it afresh, which stops the music, and fails offline.
 */
export function usePagesReady() {
  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };

    if (nav.connection?.saveData || import.meta.env.DEV) {
      return;
    }

    const fetchAll = () => {
      const { routes } = (window as unknown as { __reactRouterManifest: Manifest })
        .__reactRouterManifest;
      const files = new Set(
        Object.values(routes).flatMap((r) => (r ? [r.module, ...(r.imports ?? [])] : [])),
      );

      for (const el of document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')) {
        files.delete(el.getAttribute("href")!);
      }

      for (const href of files) {
        const link = document.createElement("link");

        link.rel = "modulepreload";
        link.href = href;
        document.head.append(link);
      }
    };
    const timer = setTimeout(
      () =>
        "requestIdleCallback" in window
          ? requestIdleCallback(fetchAll, { timeout: 4000 })
          : fetchAll(),
      1500,
    );

    return () => clearTimeout(timer);
  }, []);
}

/** True for a request that got no answer, in the words of each browser. */
export const isOffline = (error: unknown) =>
  typeof navigator !== "undefined" &&
  (navigator.onLine === false ||
    (error instanceof TypeError &&
      /failed to fetch|networkerror|load failed|network connection|dynamically imported module|importing a module/i.test(
        error.message,
      )));
