import { Link, useLocation } from "react-router";

import { Rich } from "~/components/ui/rich";
import type { Track } from "~/lib/api/client";
import { type Intent, useAddressOf } from "~/lib/social";

/** Shown in place of the comment box to people who are not signed in. */
export function CommentGate({ track }: { track: Track }) {
  const { pathname } = useLocation();
  const address = useAddressOf()(track);

  return (
    <p className="comment-gate">
      <Rich
        text="comments.gate"
        tags={{
          signIn: (label) => (
            <Link
              to={`/login?next=${encodeURIComponent(pathname)}`}
              state={{ intent: { to: "comment", name: track.title, address } satisfies Intent }}
            >
              {label}
            </Link>
          ),
        }}
      />
    </p>
  );
}
