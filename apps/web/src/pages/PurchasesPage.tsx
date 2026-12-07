import { QRCodeSVG } from 'qrcode.react';
import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { api, type Purchase } from '../api.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatDateTime, formatPrice } from '../format.ts';
import { usePolling } from '../use-polling.ts';

const CAN_PAY: Purchase['status'][] = [
  'reserved',
  'awaiting_payment',
  'payment_failed',
];

export function PurchasesPage() {
  const { data, error } = usePolling(api.purchases, 3000);
  const [receipt, setReceipt] = useState<string>();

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
              {data.map((purchase) => {
                const isOpen = receipt === purchase.reservationId;
                return (
                  <Fragment key={purchase.reservationId}>
                    <tr>
                      <th scope="row">{purchase.offerName}</th>
                      <td>{purchase.quantity}</td>
                      <td>{formatDateTime(purchase.createdAt)}</td>
                      <td>
                        {purchase.amountCents === null
                          ? '-'
                          : formatPrice(purchase.amountCents)}
                      </td>
                      <td>
                        <StatusBadge status={purchase.status} />
                        {CAN_PAY.includes(purchase.status) && (
                          <Link to={`/reservations/${purchase.reservationId}`}>
                            Pay
                          </Link>
                        )}
                        {purchase.status === 'paid' && (
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() =>
                              setReceipt(
                                isOpen ? undefined : purchase.reservationId,
                              )
                            }
                          >
                            Receipt
                          </button>
                        )}
                      </td>
                    </tr>
                    {isOpen && purchase.orderId && (
                      <tr>
                        <td colSpan={5}>
                          <div className="receipt">
                            <QRCodeSVG
                              value={`dropvault:order:${purchase.orderId}`}
                              size={160}
                              marginSize={4}
                              title={`Receipt for ${purchase.offerName}`}
                            />
                            <p>
                              Order <code>{purchase.orderId}</code>
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
