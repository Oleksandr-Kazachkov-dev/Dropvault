export type Category = 'currency_pack' | 'skin' | 'bundle';

export interface Player {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
}

export interface Game {
  id: number;
  name: string;
}

export interface Offer {
  id: number;
  name: string;
  game: Game;
  category: Category;
  priceCents: number;
  opensAt: string;
  stock: number;
  available: number;
}

export interface Reservation {
  id: string;
  offerId: number;
  quantity: number;
  status: 'active' | 'converted' | 'expired';
  createdAt: string;
  expiresAt: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: init.body ? { 'content-type': 'application/json' } : undefined,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
      code?: string;
    };
    const message = [body.message ?? 'Something went wrong'].flat().join(', ');
    throw new ApiError(response.status, message, body.code);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  me: () => request<Player>('/auth/me'),
  login: (username: string, password: string) =>
    request<Player>('/auth/login', post({ username, password })),
  logout: () => request<void>('/auth/logout', post()),
  games: (signal?: AbortSignal) => request<Game[]>('/games', { signal }),
  offers: (query: string, signal?: AbortSignal) =>
    request<{ serverTime: string; offers: Offer[] }>(`/offers?${query}`, {
      signal,
    }),
  reserve: (offerId: number, quantity: number) =>
    request<{ reservation: Reservation; serverTime: string }>(
      `/offers/${offerId}/reservations`,
      post({ quantity }),
    ),
};
