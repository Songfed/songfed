import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import type { User } from "~/lib/api/client";

export function PeopleGrid({ people }: { people: User[] }) {
  return (
    <ul className="people">
      {people.map((u) => (
        <li key={u.id}>
          <Avatar user={u} size={128} link />
          <Byline user={u} server={false} />
          <span className="handle">@{u.handle}</span>
        </li>
      ))}
    </ul>
  );
}
