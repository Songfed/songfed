import { useCallback, useEffect, useRef, useState } from "react";

const read = (form: HTMLFormElement | null) =>
  form
    ? JSON.stringify([...new FormData(form)].map(([k, v]) => [k, v instanceof File ? v.name : v]))
    : "";

/** Knows whether a form differs from how it was first shown or last saved. Put `ref` on the form and `check` on its onChange. */
export function useDirty() {
  const ref = useRef<HTMLFormElement>(null);
  const base = useRef("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    base.current = read(ref.current);
  }, []);
  const check = useCallback(() => setDirty(read(ref.current) !== base.current), []);
  const settle = useCallback(() => {
    base.current = read(ref.current);
    setDirty(false);
  }, []);

  return { ref, dirty, check, settle };
}
