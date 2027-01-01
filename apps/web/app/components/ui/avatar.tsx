import { useState } from "react";
import { Link } from "react-router";

import type { User } from "~/lib/api/client";
import { hueVars } from "~/lib/cover";

export function Avatar({
  user,
  size = 40,
  link = false,
}: {
  user: User;
  size?: number;
  link?: boolean;
}) {
  // Remembers the address that failed, so a new picture gets its own chance.
  const [broken, setBroken] = useState<string | null>(null);
  const face = (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        ...hueVars(user.handle),
      }}
    >
      {user.avatarUrl && broken !== user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setBroken(user.avatarUrl)}
        />
      ) : (
        // Drawn, because browsers round the height of text lines and a letter then sits off the middle.
        // Capitals are 0.7em tall, so the baseline is 0.35em below the middle.
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <text x="50" y="64.7" fontSize="42" textAnchor="middle" fill="currentColor">
            {Array.from(user.displayName || user.handle)[0]?.toUpperCase()}
          </text>
        </svg>
      )}
    </span>
  );

  return link ? (
    <Link to={user.path} tabIndex={-1} aria-hidden="true" className="avatar-link">
      {face}
    </Link>
  ) : (
    face
  );
}
