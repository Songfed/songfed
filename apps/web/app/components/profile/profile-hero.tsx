import { MapPin } from "@phosphor-icons/react";

import { HeroBackground } from "~/components/ui/artwork";
import { Avatar } from "~/components/ui/avatar";
import type { Profile } from "~/lib/api/client";
import { useInstance } from "~/lib/session";

export function ProfileHero({ user }: { user: Profile }) {
  const instance = useInstance()!;

  return (
    <header className="profile-hero on-dark">
      {user.bannerUrl ? (
        <img className="profile-banner" src={user.bannerUrl} alt="" />
      ) : (
        <HeroBackground src={user.avatarUrl} seed={user.handle} />
      )}
      <div className="wrap profile-id">
        <Avatar user={user} size={180} />
        <div className="labels">
          <h1>
            <span>{user.displayName}</span>
          </h1>
          <p>
            <span>{`@${user.username}@${user.domain ?? instance.domain}`}</span>
          </p>
          {user.location && (
            <p>
              <span>
                <MapPin weight="fill" aria-hidden="true" /> {user.location}
              </span>
            </p>
          )}
        </div>
      </div>
    </header>
  );
}
