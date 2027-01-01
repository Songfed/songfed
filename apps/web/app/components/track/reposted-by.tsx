import { ArrowsClockwise } from "@phosphor-icons/react";

import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import { Rich } from "~/components/ui/rich";
import { Time } from "~/components/ui/time";
import type { User } from "~/lib/api/client";

export function RepostedBy({ people, at }: { people: User[]; at: string }) {
  const [first, second, ...rest] = people;

  return (
    <p className="posted">
      <Avatar user={first!} size={24} link />
      <span>
        <Rich
          text={rest.length ? "track.reposted.more" : `track.reposted.${second ? "two" : "one"}`}
          count={rest.length}
          values={{
            name: <Byline user={first!} />,
            second: second && <Byline user={second} />,
            icon: <ArrowsClockwise weight="bold" aria-hidden="true" />,
            time: <Time iso={at} />,
          }}
        />
      </span>
    </p>
  );
}
