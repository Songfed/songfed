import { Avatar } from "~/components/ui/avatar";
import type { Comment } from "~/lib/api/client";
import { cx } from "~/lib/cx";

const MOST_SHOWN = 80;
/** Seconds that a comment stays open after the track passed it. */
const SPEAKING = 4;

const atSecond = (c: Comment) => c.timestampMs! / 1000;

/** Small faces under the waveform. While playing, the newest one that was just passed speaks up. */
export function WaveComments({
  comments,
  duration,
  current,
}: {
  comments: Comment[];
  duration: number;
  /** Seconds played, or 0 when this track is not the one playing. */
  current: number;
}) {
  const timed = comments.filter(
    (c) => c.timestampMs !== null && c.parentId === null && atSecond(c) <= duration,
  );
  const speaking =
    current > 0
      ? timed.filter((c) => atSecond(c) <= current && current - atSecond(c) < SPEAKING).at(-1)
      : undefined;

  return (
    <div className="wave-comments" aria-hidden="true">
      {timed.slice(0, MOST_SHOWN).map((c) => {
        const place = atSecond(c) / duration;

        return (
          <span
            key={c.id}
            className={cx(
              "wave-comment",
              speaking?.id === c.id && "is-speaking",
              place > 0.5 && "is-late",
            )}
            style={{ left: `${place * 100}%` }}
          >
            <Avatar user={c.user} size={20} />
            <span className="wave-bubble">
              <b>{c.user.displayName}</b> {c.text}
            </span>
          </span>
        );
      })}
    </div>
  );
}
