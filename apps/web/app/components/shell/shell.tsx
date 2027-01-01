import type { ReactNode } from "react";

import { PlayerBar } from "~/components/player/player-bar";
import { t } from "~/lib/i18n";
import { usePagesReady } from "~/lib/offline";

import { Header } from "./header";
import { RefusedCopy } from "./refused-copy";
import { Shortcuts } from "./shortcuts";
import { TabBar } from "./tab-bar";
import { Toasts } from "./toasts";

export function Shell({ children }: { children: ReactNode }) {
  usePagesReady();

  return (
    <>
      <a href="#main" className="skip">
        {t("nav.skip")}
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <div className="dock">
        <PlayerBar />
        <TabBar />
      </div>
      <Toasts />
      <RefusedCopy />
      <Shortcuts />
    </>
  );
}
