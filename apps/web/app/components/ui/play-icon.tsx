import { Pause, Play, SpinnerGap } from "@phosphor-icons/react";

/** What a play button shows: loading, a pause sign while it plays, or a play sign. */
export function PlayIcon({
  loading,
  playing,
  spinClassName,
}: {
  loading: boolean;
  playing: boolean;
  spinClassName?: string;
}) {
  if (loading) {
    return <SpinnerGap weight="bold" className={spinClassName} />;
  }

  if (playing) {
    return <Pause weight="fill" />;
  }

  return <Play weight="fill" />;
}
