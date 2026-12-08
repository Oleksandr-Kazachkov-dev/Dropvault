import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api.ts';
import { Countdown } from '../components/Countdown.tsx';
import { formatDateTime, formatPrice } from '../format.ts';
import { useNow } from '../time.ts';
import {
  isHoldOver,
  useReservation,
  type LoadedReservation,
} from '../use-reservation.ts';
import { NotFoundPage } from './NotFoundPage.tsx';

export function ReservationPage() {
  const { id = '' } = useParams();
  const { data, error, isMissing, refresh } = useReservation(id, 3000);

  if (isMissing) return <NotFoundPage />;
  if (!data) {
    return (
      <p className={error ? 'error' : 'meta'}>
        {error ? error.message : 'Loading your reservation...'}
      </p>
    );
  }
  return (
    <Hold key={id} details={data} refreshError={error} onRefresh={refresh} />
  );
}

function Hold({
  details,
  refreshError,
  onRefresh,
}: {
  details: LoadedReservation;
  refreshError?: Error;
  onRefresh: () => void;
}) {
  const { reservation, offer, order, offset } = details;
  const [message, setMessage] = useState<string>();
  const [isLeaving, setIsLeaving] = useState(false);
  const now = useNow();

  // Back from the payment page can restore this page from memory, with Pay
  // still disabled from the moment it left.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsLeaving(false);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const isPaid = order?.status === 'paid';
  const isRefund = order?.status === 'refund_required';
  const isExpired = !isPaid && isHoldOver(details, now);
  const isOpen = !isPaid && !isRefund && !isExpired;
  const total = formatPrice(offer.priceCents * reservation.quantity);

  async function handlePay() {
    setIsLeaving(true);
    setMessage(undefined);
    try {
      const { payUrl } = await api.checkout(reservation.id);
      window.location.assign(payUrl);
    } catch (failure) {
      setMessage((failure as Error).message);
      setIsLeaving(false);
      onRefresh();
    }
  }

  const note = isPaid
    ? 'Paid. It is yours.'
    : isRefund
      ? 'Your payment arrived after the hold had ended, so it will be refunded.'
      : isExpired
        ? 'Reservation expired. The units went back to the drop.'
        : order?.status === 'failed'
          ? 'Payment failed. You can try again until the timer ends.'
          : order?.status === 'pending'
            ? 'Waiting for payment. If you did not finish, press Pay again.'
            : 'Held for you. Pay before the timer ends.';

  return (
    <div className="narrow">
      <h1>{offer.name}</h1>
      <p className="meta">
        {reservation.quantity} x {formatPrice(offer.priceCents)}, reserved{' '}
        {formatDateTime(reservation.createdAt)}
      </p>
      {isOpen && (
        <p className="timer">
          Expires in{' '}
          <Countdown until={reservation.expiresAt} offset={offset} />
        </p>
      )}
      <p
        className={isPaid ? 'notice is-good' : isOpen ? 'notice' : 'notice is-bad'}
        role="status"
      >
        {note}
      </p>
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
      {/* The page keeps the last good answer, so say that it may be stale. */}
      {refreshError && (
        <p className="error" role="alert">
          Could not refresh: {refreshError.message}
        </p>
      )}
      <div className="actions">
        {!isPaid && (
          <button
            type="button"
            className="primary"
            disabled={!isOpen || isLeaving}
            onClick={() => void handlePay()}
          >
            Pay {total}
          </button>
        )}
        <Link to={isPaid || isRefund ? '/purchases' : '/'}>
          {isPaid || isRefund ? 'Go to My purchases' : 'Back to the drops'}
        </Link>
      </div>
    </div>
  );
}
