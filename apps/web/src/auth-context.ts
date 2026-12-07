import { createContext, useContext } from 'react';
import type { Player } from './api.ts';

export interface Auth {
  player: Player | null;
  /** True until the first "who am I" request has answered. */
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider');
  return auth;
}
