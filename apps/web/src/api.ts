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
  maxPerPlayer: number | null;
}

export interface Reservation {
  id: string;
  offerId: number;
  quantity: number;
  status: 'active' | 'converted' | 'expired';
  createdAt: string;
  expiresAt: string;
}

export interface ReservationDetails {
  reservation: Reservation;
  offer: { id: number; name: string; priceCents: number };
  order: {
    id: string;
    status: 'pending' | 'failed' | 'paid' | 'refund_required';
    amountCents: number;
  } | null;
  serverTime: string;
}

export interface Purchase {
  reservationId: string;
  orderId: string | null;
  offerName: string;
  quantity: number;
  amountCents: number | null;
  createdAt: string;
  expiresAt: string;
  status:
    | 'reserved'
    | 'awaiting_payment'
    | 'payment_failed'
    | 'paid'
    | 'expired'
    | 'refund_required';
}

export interface AdminOrder {
  orderId: string;
  player: string;
  offerName: string;
  quantity: number;
  amountCents: number;
  createdAt: string;
  paidAt: string | null;
  status: Purchase['status'];
}

export interface NewDrop {
  gameId: number;
  name: string;
  category: Category;
  priceCents: number;
  stock: number;
  opensAt: string;
  maxPerPlayer: number | null;
}

/** Dispatched on `window` when a request finds that the session has ended. */
export const SESSION_ENDED = 'dropvault:session-ended';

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
    // Any other 401 means the session is gone (ended, or the server was reset).
    if (response.status === 401 && path !== '/auth/login') {
      window.dispatchEvent(new Event(SESSION_ENDED));
    }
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
  reservation: (id: string, signal?: AbortSignal) =>
    request<ReservationDetails>(`/reservations/${encodeURIComponent(id)}`, {
      signal,
    }),
  checkout: (reservationId: string) =>
    request<{ payUrl: string }>(
      `/reservations/${encodeURIComponent(reservationId)}/checkout`,
      post(),
    ),
  purchases: (signal?: AbortSignal) =>
    request<Purchase[]>('/me/purchases', { signal }),
  adminOrders: (signal?: AbortSignal) =>
    request<AdminOrder[]>('/admin/orders', { signal }),
  createDrop: (drop: NewDrop) =>
    request<{ id: number }>('/admin/offers', post(drop)),
};
