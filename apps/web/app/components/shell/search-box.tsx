import { MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { Form, useLocation, useSearchParams } from "react-router";

import { t } from "~/lib/i18n";

export function SearchBox() {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const q = pathname === "/search" ? (params.get("q") ?? "") : "";
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (input.current && document.activeElement !== input.current) {
      input.current.value = q;
    }
  }, [q]);

  // That page starts with its own, larger search box.
  if (pathname === "/search" && !q) {
    return null;
  }

  return (
    <Form action="/search" role="search" className="search">
      <input
        ref={input}
        type="search"
        name="q"
        defaultValue={q}
        required
        placeholder={t("nav.searchPlaceholder")}
        aria-label={t("nav.search")}
        autoComplete="off"
        enterKeyHint="search"
        maxLength={200}
      />
      <button type="submit" aria-label={t("nav.search")}>
        <MagnifyingGlass weight="bold" />
      </button>
    </Form>
  );
}
