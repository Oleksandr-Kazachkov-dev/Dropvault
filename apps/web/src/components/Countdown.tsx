import { formatCountdown, useNow } from '../time.ts';

/** Ticks on its own, so a countdown does not re-render the page around it. */
export function Countdown({ until, offset }: { until: string; offset: number }) {
  const now = useNow();
  return (
    <time className="countdown" dateTime={until}>
      {formatCountdown(Date.parse(until) - (now + offset))}
    </time>
  );
}
