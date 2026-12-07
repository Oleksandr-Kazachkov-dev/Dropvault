// These lists mirror the CHECK constraints in the init migration.

export const CATEGORIES = ['currency_pack', 'skin', 'bundle'] as const;
export type Category = (typeof CATEGORIES)[number];

export type ReservationStatus = 'active' | 'converted' | 'expired';
export type OrderStatus = 'pending' | 'failed' | 'paid' | 'refund_required';
