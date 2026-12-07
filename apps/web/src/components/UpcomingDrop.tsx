import { memo } from 'react';
import type { Offer } from '../api.ts';
import { CATEGORY_LABELS, formatDateTime, formatPrice } from '../format.ts';
import { Countdown } from './Countdown.tsx';

export const UpcomingDrop = memo(function UpcomingDrop({
  offer,
  offset,
}: {
  offer: Offer;
  offset: number;
}) {
  return (
    <li className="upcoming">
      <p className="opens">
        Opens in <Countdown until={offer.opensAt} offset={offset} />
        <span className="meta">{formatDateTime(offer.opensAt)}</span>
      </p>
      <h3>{offer.name}</h3>
      <p className="meta">
        {offer.game.name} / {CATEGORY_LABELS[offer.category]}
      </p>
      <div className="upcoming-foot">
        <p>
          <strong>{formatPrice(offer.priceCents)}</strong>
          <span className="meta">
            {' '}
            {offer.stock} units
            {offer.maxPerPlayer !== null &&
              `, limit ${offer.maxPerPlayer} per player`}
          </span>
        </p>
        <button
          type="button"
          disabled
          aria-label={`Reserve ${offer.name} (not open yet)`}
        >
          Reserve
        </button>
      </div>
    </li>
  );
});
