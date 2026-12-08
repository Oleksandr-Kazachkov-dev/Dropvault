import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api, ApiError } from '../api.ts';
import { useAuth } from '../auth-context.ts';
import { LiveDrop } from '../components/LiveDrop.tsx';
import { OfferFilters } from '../components/OfferFilters.tsx';
import { UpcomingDrop } from '../components/UpcomingDrop.tsx';
import { toOfferQuery } from '../offer-query.ts';
import { clockOffset, useNow } from '../time.ts';
import { usePolling } from '../use-polling.ts';

/** How often other players' reservations show up. */
const POLL_MS = 3000;

export function OffersPage() {
  const { player, isLoading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = toOfferQuery(params);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const { offers, serverTime } = await api.offers(query, signal);
      return { offers, offset: clockOffset(serverTime) };
    },
    [query],
  );
  const { data, error, refresh } = usePolling(load, POLL_MS);
  const offset = data?.offset ?? 0;
  const now = useNow() + offset;

  const reserve = useCallback(
    async (offerId: number, quantity: number) => {
      const logIn = () => {
        const next = encodeURIComponent(`/${window.location.search}`);
        void navigate(`/login?next=${next}`);
      };
      // `player` is also null while the session is still being checked. Let the
      // server decide then: it answers 401 to a guest, handled below.
      if (!player && !isLoading) return logIn();
      try {
        const { reservation } = await api.reserve(offerId, quantity);
        void navigate(`/reservations/${reservation.id}`);
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 401) {
          return logIn();
        }
        refresh(); // the numbers on screen are out of date
        throw failure;
      }
    },
    [player, isLoading, navigate, refresh],
  );

  const offers = data?.offers ?? [];
  // A drop moves to "Live now" the moment its countdown ends.
  const live = offers.filter((o) => Date.parse(o.opensAt) <= now).reverse();
  const upcoming = offers.filter((o) => Date.parse(o.opensAt) > now);

  return (
    <>
      <h1>Drops</h1>
      <OfferFilters />
      {error && (
        <p className="error" role="alert">
          Could not load drops: {error.message}
        </p>
      )}
      {!data && !error && <p className="meta">Loading drops...</p>}
      {data && offers.length === 0 && (
        <p className="empty">No drops match these filters.</p>
      )}
      <div className="board">
        {live.length > 0 && (
          <section aria-labelledby="live-heading">
            <h2 id="live-heading">
              Live now <span className="count">{live.length}</span>
            </h2>
            <ul className="rows">
              {live.map((offer) => (
                <LiveDrop key={offer.id} offer={offer} onReserve={reserve} />
              ))}
            </ul>
          </section>
        )}
        {upcoming.length > 0 && (
          <section aria-labelledby="soon-heading">
            <h2 id="soon-heading">
              Opening soon <span className="count">{upcoming.length}</span>
            </h2>
            <ul className="rows">
              {upcoming.map((offer) => (
                <UpcomingDrop key={offer.id} offer={offer} offset={offset} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
