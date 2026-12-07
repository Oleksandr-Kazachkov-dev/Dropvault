import { api } from '../api.ts';
import { formatDateTime, formatPrice } from '../format.ts';
import { usePolling } from '../use-polling.ts';
import { StatusBadge } from './StatusBadge.tsx';

export function AdminOrders() {
  const { data, error } = usePolling(api.adminOrders, 3000);

  return (
    <section aria-labelledby="orders-heading">
      <h2 id="orders-heading">
        Orders {data && <span className="count">{data.length}</span>}
      </h2>
      {error && (
        <p className="error" role="alert">
          {error.message}
        </p>
      )}
      {!data && !error && <p className="meta">Loading...</p>}
      {data?.length === 0 && <p className="empty">No orders yet.</p>}
      {data && data.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Offer</th>
                <th scope="col">Qty</th>
                <th scope="col">Total</th>
                <th scope="col">Ordered</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((order) => (
                <tr key={order.orderId}>
                  <th scope="row">{order.player}</th>
                  <td>{order.offerName}</td>
                  <td>{order.quantity}</td>
                  <td>{formatPrice(order.amountCents)}</td>
                  <td>{formatDateTime(order.createdAt)}</td>
                  <td>
                    <StatusBadge status={order.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
