import { useCallback, useEffect, useRef, useState } from "react";

import type { Page } from "./api/client";
import { toastError } from "./toast";

/** Holds the first page from a loader plus every page fetched after it. */
export function usePages<T extends { id: string }>(
  first: Page<T>,
  fetchNext: (cursor: string) => Promise<Page<T>>,
) {
  const [base, setBase] = useState(first);
  const [items, setItems] = useState(first.items);
  const [cursor, setCursor] = useState(first.nextCursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  if (base !== first) {
    setBase(first);
    setItems(first.items);
    setCursor(first.nextCursor);
    setFailed(false);
  }

  const current = useRef(first);

  current.current = first;
  const next = useRef(fetchNext);

  next.current = fetchNext;

  const more = useCallback(async () => {
    if (!cursor || loading) {
      return;
    }

    const started = current.current;

    setLoading(true);
    setFailed(false);

    try {
      const page = await next.current(cursor);

      if (current.current !== started) {
        return;
      }

      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));

        return [...prev, ...page.items.filter((i) => !seen.has(i.id))];
      });
      setCursor(page.nextCursor);
    } catch (err) {
      setFailed(true);
      toastError(err);
    } finally {
      setLoading(false);
    }
  }, [cursor, loading]);

  return { items, setItems, hasMore: cursor !== null, loading, failed, more };
}

/** Calls `onVisible` when the element comes within a screen of the viewport. */
export function useNearViewport(onVisible: () => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisible);

  cb.current = onVisible;
  useEffect(() => {
    if (!enabled || !ref.current) {
      return;
    }

    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && cb.current(), {
      rootMargin: "600px",
    });

    io.observe(ref.current);

    return () => io.disconnect();
  }, [enabled]);

  return ref;
}
