import { Prisma } from '../generated/prisma/client.js';

export type PurchaseStatus =
  | 'reserved'
  | 'awaiting_payment'
  | 'payment_failed'
  | 'paid'
  | 'expired'
  | 'refund_required';

/**
 * What a reservation (`r`) and its order (`o`, possibly absent) mean to a
 * person. Order matters: money states win, then the window, then the payment.
 */
export function purchaseStatusSql(now: Date): Prisma.Sql {
  return Prisma.sql`CASE
    WHEN o.status = 'paid' THEN 'paid'
    WHEN o.status = 'refund_required' THEN 'refund_required'
    WHEN r.status = 'expired' OR r.expires_at <= ${now}::timestamptz
      THEN 'expired'
    WHEN o.status = 'pending' THEN 'awaiting_payment'
    WHEN o.status = 'failed' THEN 'payment_failed'
    ELSE 'reserved'
  END`;
}
