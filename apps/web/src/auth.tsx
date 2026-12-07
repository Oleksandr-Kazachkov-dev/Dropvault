import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type Player } from './api.ts';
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

  const auth = useMemo<Auth>(
    () => ({
      player,
      isLoading,
      login: async (username, password) => {
        setPlayer(await api.login(username, password));
      },
      logout: async () => {
        await api.logout();
        setPlayer(null);
      },
    }),
    [player, isLoading],
  );

  return <AuthContext value={auth}>{children}</AuthContext>;
}
