import { GlobeSimple, LinkSimple } from "@phosphor-icons/react";

import { SideBlock } from "~/components/lists/side-block";
import { Colophon } from "~/components/side/colophon";
import { TrackMini } from "~/components/track/track-mini";
import { Rich } from "~/components/ui/rich";
import type { Profile, Track } from "~/lib/api/client";
import { safeUrl } from "~/lib/format";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

import { ProfileCounts } from "./profile-counts";

/** The side column of a profile: numbers, bio, links and recent likes. */
export function ProfileSide({ user, likes }: { user: Profile; likes: Track[] }) {
  const likesPath = `${user.path}/likes`;
  return (
    <aside className="side" aria-label={t("profile.about", { name: user.displayName })}>
      <ProfileCounts user={user} />
      {user.viewer?.followsYou && <p className="note">{t("profile.followsYou")}</p>}
      {user.bioHtml && <div className="prose" dangerouslySetInnerHTML={{ __html: user.bioHtml }} />}
      {user.links.length > 0 && <ProfileLinks links={user.links} />}
      {!user.isLocal && <ProfileOrigin user={user} />}
      {likes.length > 0 && (
        <SideBlock title={t("profile.tab.likes")} to={likesPath}>
          <ul>
            {likes.map((t) => (
              <TrackMini key={t.id} track={t} list={likes} source={likesPath} />
            ))}
          </ul>
        </SideBlock>
      )}
      <Colophon />
    </aside>
  );
}

function ProfileLinks({ links }: { links: Profile["links"] }) {
  return (
    <ul className="links">
      {links.map((link) => {
        const href = safeUrl(link.url);
        return (
          href && (
            <li key={link.url}>
              <LinkSimple aria-hidden="true" />
              <a href={href} rel="me nofollow noopener noreferrer" target="_blank">
                {link.label}
              </a>
            </li>
          )
        );
      })}
    </ul>
  );
}

/** Says that this is a copy of a profile from another server. */
function ProfileOrigin({ user }: { user: Profile }) {
  const instance = useInstance()!;
  const original = safeUrl(user.originalUrl);
  if (!original) return null;
  return (
    <p className="origin">
      <GlobeSimple aria-hidden="true" />
      <span>
        <Rich
          text="profile.origin"
          values={{ name: user.displayName, server: user.domain, site: instance.name }}
          tags={{
            link: (server) => (
              <a href={original} rel="noopener noreferrer" target="_blank">
                {server}
              </a>
            ),
          }}
        />
      </span>
    </p>
  );
}
