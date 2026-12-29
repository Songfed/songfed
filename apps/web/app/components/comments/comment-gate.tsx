import { Link, useLocation } from "react-router";

import { Rich } from "~/components/ui/rich";
import type { Intent } from "~/lib/social";

/** Shown in place of the comment box to people who are not signed in. */
export function CommentGate({ trackTitle }: { trackTitle: string }) {
  const { pathname } = useLocation();
  return (
    <p className="comment-gate">
      <Rich
        text="comments.gate"
        tags={{
          signIn: (label) => (
            <Link
              to={`/login?next=${encodeURIComponent(pathname)}`}
              state={{ intent: { to: "comment", name: trackTitle } satisfies Intent }}
            >
              {label}
            </Link>
          ),
        }}
      />
    </p>
  );
}
