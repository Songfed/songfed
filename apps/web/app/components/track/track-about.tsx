import { ArrowSquareOut, GlobeSimple } from "@phosphor-icons/react";

import { Rich } from "~/components/ui/rich";
import { Tag } from "~/components/ui/tag";
import type { Track } from "~/lib/api/client";
import { licenseLabel, licenseUrl, safeUrl } from "~/lib/format";
import { t } from "~/lib/i18n";

/** Description, tags, license, and where a track from another server was published. */
export function TrackAbout({ track }: { track: Track }) {
  const license = licenseUrl(track.license);

  return (
    <>
      {track.descriptionHtml && (
        <div className="prose" dangerouslySetInnerHTML={{ __html: track.descriptionHtml }} />
      )}
      {track.tags.length > 0 && (
        <ul className="tag-list" aria-label={t("track.tags")}>
          {track.tags.map((tag) => (
            <li key={tag}>
              <Tag name={tag} />
            </li>
          ))}
        </ul>
      )}
      <p className="note">
        {license ? (
          <a href={license} rel="license noopener noreferrer" target="_blank">
            {licenseLabel(track.license)}
          </a>
        ) : (
          licenseLabel(track.license)
        )}
      </p>
      {!track.isLocal && <TrackOrigin track={track} />}
    </>
  );
}

function TrackOrigin({ track }: { track: Track }) {
  const original = safeUrl(track.originalUrl);

  return (
    <p className="origin">
      <GlobeSimple aria-hidden="true" />
      <span>
        <Rich
          text="track.origin"
          values={{ server: track.originDomain }}
          tags={{
            link: (server) =>
              original ? (
                <a href={original} target="_blank" rel="noopener noreferrer">
                  {server} <ArrowSquareOut aria-hidden="true" />
                </a>
              ) : (
                server
              ),
          }}
        />
      </span>
    </p>
  );
}
