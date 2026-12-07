import { useEffect, useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import { api, type Category, type Game } from '../api.ts';
import { CATEGORY_LABELS } from '../format.ts';

/** A `datetime-local` value in the browser's own time zone. */
function localInputValue(date: Date): string {
  const shifted = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(shifted).toISOString().slice(0, 16);
}

export function NewDropForm() {
  const [games, setGames] = useState<Game[]>([]);
  const [soon] = useState(() =>
    localInputValue(new Date(Date.now() + 2 * 60_000)),
  );
  const [created, setCreated] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api
      .games(controller.signal)
      .then(setGames)
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setMessage(failure.message);
      });
    return () => controller.abort();
  }, []);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const text = (name: string) => String(fields.get(name) ?? '');
    const max = text('maxPerPlayer');

    setIsBusy(true);
    setCreated(undefined);
    setMessage(undefined);
    try {
      await api.createDrop({
        gameId: Number(text('gameId')),
        name: text('name'),
        category: text('category') as Category,
        priceCents: Math.round(Number(text('price')) * 100),
        stock: Number(text('stock')),
        opensAt: new Date(text('opensAt')).toISOString(),
        maxPerPlayer: max === '' ? null : Number(max),
      });
      setCreated(text('name'));
      form.reset();
    } catch (failure) {
      setMessage((failure as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section aria-labelledby="new-drop-heading">
      <h2 id="new-drop-heading">New drop</h2>
      <form className="stack" onSubmit={(event) => void handleSubmit(event)}>
        <label>
          Game
          <select name="gameId" required>
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input name="name" required maxLength={120} />
        </label>
        <label>
          Category
          <select name="category">
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Price (USD)
          <input
            name="price"
            type="number"
            required
            min="0.01"
            max="10000"
            step="0.01"
          />
        </label>
        <label>
          Stock
          <input name="stock" type="number" required min="1" max="100000" />
        </label>
        <label>
          Opens at
          <input
            name="opensAt"
            type="datetime-local"
            required
            defaultValue={soon}
          />
        </label>
        <label>
          Max per player (optional)
          <input name="maxPerPlayer" type="number" min="1" max="100000" />
        </label>
        <button type="submit" className="primary" disabled={isBusy}>
          Create drop
        </button>
      </form>
      {created && (
        <p className="notice is-good" role="status">
          Created {created}. <Link to="/">See it in the drops</Link>
        </p>
      )}
      {message && (
        <p className="error" role="alert">
          {message}
        </p>
      )}
    </section>
  );
}
