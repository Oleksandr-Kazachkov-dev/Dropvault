import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth-context.ts';

/** Sends visitors to log in, then back. The API enforces access on its own. */
export function RequireLogin() {
  const { player, isLoading } = useAuth();
  const { pathname, search } = useLocation();

  if (isLoading) return <p className="meta">Loading...</p>;
  if (!player) {
    const next = encodeURIComponent(pathname + search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  // A different player must never see what the previous one loaded.
  return <Outlet key={player.id} />;
}
