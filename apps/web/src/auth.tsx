import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, SESSION_ENDED, type Player } from './api.ts';
import { AuthContext, type Auth } from './auth-context.ts';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    api
      .me()
      .then(setPlayer)
      .catch(() => setPlayer(null))
      .finally(() => setIsLoading(false));
  }, []);

  // The session can end behind our back: it expires, or the server is reset.
  useEffect(() => {
    const forget = () => setPlayer(null);
    window.addEventListener(SESSION_ENDED, forget);
    return () => window.removeEventListener(SESSION_ENDED, forget);
  }, []);

  const auth = useMemo<Auth>(
    () => ({
      player,
      isLoading,
      login: async (username, password) => {
        setPlayer(await api.login(username, password));
      },
      logout: async () => {
        try {
          await api.logout();
        } catch (failure) {
          // A session that has already ended is what logging out asked for.
          // Anything else leaves the cookie valid, so stay logged in.
          const isAlreadyOut =
            failure instanceof ApiError && failure.status === 401;
          if (!isAlreadyOut) throw failure;
        }
        setPlayer(null);
      },
    }),
    [player, isLoading],
  );

  return <AuthContext value={auth}>{children}</AuthContext>;
}
