import { SideBlock } from "~/components/lists/side-block";
import { PersonMini } from "~/components/people/person-mini";
import type { Profile } from "~/lib/api/client";
import { t } from "~/lib/i18n";

export function WhoToFollow({ people }: { people: Profile[] }) {
  if (!people.length) {
    return null;
  }

  return (
    <SideBlock title={t("side.artists")}>
      <ul>
        {people.map((u) => (
          <PersonMini key={u.id} user={u} />
        ))}
      </ul>
    </SideBlock>
  );
}
