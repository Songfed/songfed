import { More } from "~/components/lists/more";
import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import { api, type Page, type User } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { usePages } from "~/lib/use-pages";

import { LiftSuspension } from "./lift-suspension";

export function SuspendedAccounts({ first }: { first: Page<User> }) {
  const pages = usePages(first, (cursor) =>
    api.adminListSuspendedUsers({ query: { cursor, limit: 50 } }),
  );

  return (
    <section>
      <h2>{t("moderation.suspendedTitle")}</h2>
      {pages.items.length ? (
        <ul className="blocks">
          {pages.items.map((u) => (
            <li key={u.id}>
              <Avatar user={u} size={32} />
              <Byline user={u} />
              <LiftSuspension user={u} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">{t("moderation.nobodySuspended")}</p>
      )}
      <More pages={pages} auto={false} />
    </section>
  );
}
