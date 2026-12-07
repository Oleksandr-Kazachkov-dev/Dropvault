import { Link } from 'react-router';
import { api, type Purchase } from '../api.ts';
import { formatDateTime, formatPrice } from '../format.ts';
import { usePolling } from '../use-polling.ts';

const STATUS: Record<Purchase['status'], { label: string; tone: string }> = {
  reserved: { label: 'Reserved', tone: 'is-open' },
  awaiting_payment: { label: 'Awaiting payment', tone: 'is-open' },
  payment_failed: { label: 'Payment failed', tone: 'is-bad' },
  paid: { label: 'Paid', tone: 'is-good' },
  expired: { label: 'Expired', tone: '' },
  refund_required: { label: 'Refund due', tone: 'is-bad' },
};

const CAN_PAY: Purchase['status'][] = [
  'reserved',
  'awaiting_payment',
  'payment_failed',
];

export function PurchasesPage() {
  const { data, error } = usePolling(api.purchases, 3000);

  return (
    <>
      <h1>My purchases</h1>
      {error && (
        <p className="error" role="alert">
          {error.message}
        </p>
      )}
      {!data && !error && <p className="meta">Loading...</p>}
      {data?.length === 0 && (
        <p className="empty">
          Nothing yet. <Link to="/">See the drops</Link>
        </p>
      )}
      {data && data.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Offer</th>
                <th scope="col">Qty</th>
                <th scope="col">Time</th>
                <th scope="col">Total</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((purchase) => (
                <tr key={purchase.reservationId}>
                  <th scope="row">{purchase.offerName}</th>
                  <td>{purchase.quantity}</td>
                  <td>{formatDateTime(purchase.createdAt)}</td>
                  <td>
                    {purchase.amountCents === null
                      ? '-'
                      : formatPrice(purchase.amountCents)}
                  </td>
                  <td>
                    <span className={`badge ${STATUS[purchase.status].tone}`}>
                      {STATUS[purchase.status].label}
                    </span>
                    {CAN_PAY.includes(purchase.status) && (
                      <Link to={`/reservations/${purchase.reservationId}`}>
                        Pay
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
