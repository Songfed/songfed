import { Link } from "react-router";

import { cx } from "~/lib/cx";
import { tagPath } from "~/lib/format";

/** Only tags carry a "#": a genre is a plain word. */
export const Tag = ({ name, genre }: { name: string; genre?: boolean }) => (
  <Link className={cx("tag", !genre && "is-hash")} to={tagPath(name)}>
    {name}
  </Link>
);
