import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useNow } from '../time.ts';
import {
  isHoldOver,
  useReservation,
  type LoadedReservation,
} from '../use-reservation.ts';
import { NotFoundPage } from './NotFoundPage.tsx';

const GIVE_UP_MS = 60_000;

/**
 * Where the payment provider sends the browser back. Arriving here proves
 * nothing, so the page only reports what the API has heard from the webhook.
 */
export function CheckoutReturnPage() {
  const [params] = useSearchParams();
  const id = params.get('reservation') ?? '';
  const [isTakingLong, setIsTakingLong] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsTakingLong(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, []);

  const isDone = useCallback(
    ({ order }: LoadedReservation) =>
      isTakingLong || order?.status !== 'pending',
    [isTakingLong],
  );
  const { data, error, isMissing } = useReservation(id, 1500, isDone);
  const now = useNow();

  if (!id || isMissing) return <NotFoundPage />;

  const status = data?.order?.status;
  // Polling stops at a final answer, so the end of the hold is read off the clock.
  const isOver = data !== undefined && isHoldOver(data, now);
  const [title, text] =
    status === 'paid'
      ? ['Paid', 'The payment is confirmed. It is yours.']
      : status === 'failed'
        ? [
            'Payment failed',
            isOver
              ? 'The hold has ended, so the units went back to the drop.'
              : 'Your units are still held until the timer ends.',
          ]
        : status === 'refund_required'
          ? ['Too late', 'The hold had ended, so the payment will be refunded.']
          : data && !data.order
            ? ['No payment yet', 'Nothing has been paid for this reservation.']
            : isTakingLong
              ? ['Still waiting', 'No confirmation yet. Check My purchases later.']
              : [
                  'Waiting for payment confirmation...',
                  'This page updates by itself.',
                ];

  return (
    <div className="narrow" role="status">
      <h1>{title}</h1>
      {data && (
        <p className="meta">
          {data.reservation.quantity} x {data.offer.name}
        </p>
      )}
      <p
        className={
          status === 'paid'
            ? 'notice is-good'
            : status === 'failed' || status === 'refund_required'
              ? 'notice is-bad'
              : 'notice'
        }
      >
        {text}
      </p>
      {error && <p className="error">{error.message}</p>}
      <div className="actions">
        {status !== 'paid' && status !== 'refund_required' && (
          <Link to={`/reservations/${id}`}>Back to your reservation</Link>
        )}
        <Link to="/purchases">My purchases</Link>
        <Link to="/">Drops</Link>
      </div>
    </div>
  );
}
