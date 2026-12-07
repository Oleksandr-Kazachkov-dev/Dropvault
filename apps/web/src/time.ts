import { useEffect, useState } from 'react';

/**
 * Server time minus browser time. Countdowns add it to `Date.now()`, so a wrong
 * clock on the player's machine does not move a drop or a hold.
 */
export const clockOffset = (serverTime: string) =>
  Date.parse(serverTime) - Date.now();

/** Browser time, refreshed every second. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** `04:59`, `01:00:00` or `2d 03:00:00`. */
export function formatCountdown(milliseconds: number): string {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor(total / 3600) % 24;
  const parts = [Math.floor(total / 60) % 60, total % 60];
  if (days > 0 || hours > 0) parts.unshift(hours);
  const clock = parts.map((part) => String(part).padStart(2, '0')).join(':');
  return days > 0 ? `${days}d ${clock}` : clock;
}
