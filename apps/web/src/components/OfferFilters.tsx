import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, type Game } from '../api.ts';
import { CATEGORY_LABELS } from '../format.ts';

/** The filters live in the page URL; the list reads them from there. */
export function OfferFilters() {
  const [params, setParams] = useSearchParams();
  const [games, setGames] = useState<Game[]>([]);
  const search = useRef<HTMLInputElement>(null);
  const pending = useRef<number>(undefined);
  const q = params.get('q') ?? '';

  useEffect(() => {
    const controller = new AbortController();
    api
      .games(controller.signal)
      .then(setGames)
      .catch(() => {}); // the list shows its own error if the API is away
    return () => controller.abort();
  }, []);

  // Follow the URL when it changes from outside (header link, "Clear").
  useEffect(() => {
    const input = search.current;
    if (input && input !== document.activeElement) input.value = q;
  }, [q]);

  useEffect(() => () => window.clearTimeout(pending.current), []);

  function set(name: string, value: string) {
    // Read the live URL: a delayed search must not undo a newer filter.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  function handleSearch(value: string) {
    window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => set('q', value.trim()), 300);
  }

  function handleClear() {
    window.clearTimeout(pending.current);
    setParams({}, { replace: true });
  }

  return (
    <form
      className="filters"
      role="search"
      onSubmit={(event) => event.preventDefault()}
    >
      <label className="wide">
        Search by name
        <input
          ref={search}
          type="search"
          defaultValue={q}
          placeholder="e.g. dragon"
          onChange={(event) => handleSearch(event.target.value)}
        />
      </label>
      <label>
        Game
        <select
          value={params.get('gameId') ?? ''}
          onChange={(event) => set('gameId', event.target.value)}
        >
          <option value="">All games</option>
          {games.map((game) => (
            <option key={game.id} value={game.id}>
              {game.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select
          value={params.get('category') ?? ''}
          onChange={(event) => set('category', event.target.value)}
        >
          <option value="">All categories</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Opens from
        <input
          type="date"
          value={params.get('from') ?? ''}
          onChange={(event) => set('from', event.target.value)}
        />
      </label>
      <label>
        Opens to
        <input
          type="date"
          value={params.get('to') ?? ''}
          onChange={(event) => set('to', event.target.value)}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={params.get('live') === '1'}
          onChange={(event) => set('live', event.target.checked ? '1' : '')}
        />
        Show only live drops
      </label>
      {params.size > 0 && (
        <button type="button" onClick={handleClear}>
          Clear filters
        </button>
      )}
    </form>
  );
}
