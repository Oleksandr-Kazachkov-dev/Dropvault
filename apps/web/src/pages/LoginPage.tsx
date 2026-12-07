import { useState, type SubmitEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth-context.ts';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [message, setMessage] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setIsBusy(true);
    setMessage(undefined);
    try {
      await login(String(form.get('username')), String(form.get('password')));
      // Only paths inside this app: "//example.com" would leave the site.
      const next = params.get('next') ?? '/';
      void navigate(/^\/(?![/\\])/.test(next) ? next : '/', { replace: true });
    } catch (error) {
      setMessage((error as Error).message);
      setIsBusy(false);
    }
  }

  return (
    <div className="narrow">
      <h1>Log in</h1>
      <form className="stack" onSubmit={(event) => void handleSubmit(event)}>
        <label>
          Username
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}
        <button type="submit" className="primary" disabled={isBusy}>
          Log in
        </button>
      </form>
      <p className="meta">
        Test players: <code>alice</code> / <code>alice-pass</code> and{' '}
        <code>bob</code> / <code>bob-pass</code>.
      </p>
    </div>
  );
}
