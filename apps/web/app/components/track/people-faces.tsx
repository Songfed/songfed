import { Link } from "react-router";

import { SideBlock } from "~/components/lists/side-block";
import { Avatar } from "~/components/ui/avatar";
import type { User } from "~/lib/api/client";

export const PeopleFaces = ({
  title,
  icon,
  people,
}: {
  title: string;
  icon: React.ReactNode;
  people: User[];
}) =>
  people.length ? (
    <SideBlock title={title} icon={icon}>
      <ul className="faces">
        {people.map((u) => (
          <li key={u.id}>
            <Link to={u.path} aria-label={u.displayName} title={u.displayName}>
              <Avatar user={u} size={40} />
            </Link>
          </li>
        ))}
      </ul>
    </SideBlock>
  ) : null;
