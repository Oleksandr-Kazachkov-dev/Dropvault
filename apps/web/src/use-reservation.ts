import { useCallback } from 'react';
import { api, ApiError, type ReservationDetails } from './api.ts';
import { clockOffset } from './time.ts';
import { usePolling } from './use-polling.ts';

export type LoadedReservation = ReservationDetails & { offset: number };

/** Whether the window is over, judged by the server's clock. */
export const isHoldOver = (
  { reservation, offset }: LoadedReservation,
  now: number,
): boolean =>
  reservation.status === 'expired' ||
  Date.parse(reservation.expiresAt) <= now + offset;

/** One of the player's own reservations, kept up to date. */
export function useReservation(
  id: string,
  intervalMs: number,
  isDone?: (details: LoadedReservation) => boolean,
) {
  const load = useCallback(
    async (signal: AbortSignal): Promise<LoadedReservation> => {
      const details = await api.reservation(id, signal);
      return { ...details, offset: clockOffset(details.serverTime) };
    },
    [id],
  );
  const result = usePolling(load, intervalMs, isDone);

  // Someone else's reservation and a made-up id look the same on purpose.
  const isMissing =
    result.error instanceof ApiError &&
    (result.error.status === 404 || result.error.status === 400);
  return { ...result, isMissing };
}
