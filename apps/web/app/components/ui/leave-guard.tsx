import { type ReactNode, useEffect, useRef } from "react";
import { useBlocker } from "react-router";

import { t } from "~/lib/i18n";

import { Confirm } from "./confirm";

/** Asks before a page with unsaved changes is left. `leaving` is read at that moment, so saving can turn it off first. */
export function LeaveGuard({
  leaving,
  title = t("leave.title"),
  keep = t("leave.keep"),
  children,
}: {
  leaving: () => boolean;
  title?: string;
  keep?: string;
  children: ReactNode;
}) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname && leaving(),
  );
  const check = useRef(leaving);

  check.current = leaving;
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (check.current()) {
        e.preventDefault();
      }
    };

    addEventListener("beforeunload", warn);

    return () => removeEventListener("beforeunload", warn);
  }, []);

  return (
    <Confirm
      open={blocker.state === "blocked"}
      onClose={() => blocker.reset?.()}
      title={title}
      keep={keep}
      act={t("leave.act")}
      onConfirm={() => blocker.proceed?.()}
    >
      {children}
    </Confirm>
  );
}
