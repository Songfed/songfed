import { useState } from "react";
import { useRevalidator } from "react-router";

import { Avatar } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { Byline } from "~/components/ui/byline";
import { api, type TeamMember } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";
import { toast, toastError } from "~/lib/toast";

import { type Role, roles } from "./roles";

/** Someone on the team. Nobody can change their own role, so there is always an admin left. */
export function TeamRow({ member: { user, role } }: { member: TeamMember }) {
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const isMe = useMe()?.id === user.id;
  const change = async (next: Role | "user", done: string) => {
    setBusy(true);

    try {
      await api.adminSetRole({ params: { ref: user.handle }, body: { role: next } });
      toast(done);
      await revalidate();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li>
      <Avatar user={user} size={32} link />
      <Byline user={user} />
      {isMe ? (
        <span className="note">{t("team.you")}</span>
      ) : (
        <span className="team-tools">
          <select
            aria-label={t("team.roleOf", { name: user.displayName })}
            value={role}
            disabled={busy}
            onChange={(e) => void change(e.target.value as Role, t("team.changed"))}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {t(`team.roles.${r}`)}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            busy={busy}
            aria-label={t("team.removeName", { name: user.displayName })}
            onClick={() => void change("user", t("team.removed", { name: user.displayName }))}
          >
            {t("team.remove")}
          </Button>
        </span>
      )}
    </li>
  );
}
