import { useCallback } from 'react';
import { api, ApiError, type ReservationDetails } from './api.ts';
import { clockOffset } from './time.ts';
import { usePolling } from './use-polling.ts';

export type LoadedReservation = ReservationDetails & { offset: number };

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
