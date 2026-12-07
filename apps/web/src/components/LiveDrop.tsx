import { memo, useState, type SubmitEvent } from 'react';
import type { Offer } from '../api.ts';
import { CATEGORY_LABELS, formatPrice } from '../format.ts';

interface Props {
  offer: Offer;
  onReserve: (offerId: number, quantity: number) => Promise<void>;
}

export const LiveDrop = memo(function LiveDrop({ offer, onReserve }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const isSoldOut = offer.available === 0;
  const choices = Math.max(
    1,
    Math.min(3, offer.available, offer.maxPerPlayer ?? 3),
  );
  const chosen = Math.min(quantity, choices);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsBusy(true);
    setMessage(undefined);
    try {
      await onReserve(offer.id, chosen);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <li className="drop">
      <div className="drop-info">
        <h3>{offer.name}</h3>
        <p className="meta">
          {offer.game.name} / {CATEGORY_LABELS[offer.category]}
        </p>
        {offer.maxPerPlayer !== null && (
          <p className="meta limit">Limit {offer.maxPerPlayer} per player</p>
        )}
        <div className="meter" aria-hidden="true">
          <span style={{ width: `${(offer.available / offer.stock) * 100}%` }} />
        </div>
        <p className={isSoldOut ? 'left is-out' : 'left'}>
          {isSoldOut
            ? 'Sold out'
            : `${offer.available} of ${offer.stock} left`}
        </p>
      </div>
      <p className="price">{formatPrice(offer.priceCents)}</p>
      <form className="buy" onSubmit={(event) => void handleSubmit(event)}>
        <label>
          Qty
          <select
            value={chosen}
            disabled={isSoldOut}
            onChange={(event) => setQuantity(Number(event.target.value))}
          >
            {Array.from({ length: choices }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="primary"
          disabled={isSoldOut || isBusy}
          aria-label={`Reserve ${offer.name}`}
        >
          Reserve
        </button>
      </form>
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
    </li>
  );
});
