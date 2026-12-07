import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type PurchaseStatus =
  | 'reserved'
  | 'awaiting_payment'
  | 'payment_failed'
  | 'paid'
  | 'expired'
  | 'refund_required';

export interface Purchase {
  reservationId: string;
  orderId: string | null;
  offerName: string;
  quantity: number;
  amountCents: number | null;
  createdAt: Date;
  expiresAt: Date;
  status: PurchaseStatus;
}

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** `playerId` comes from the session, never from the request. */
  forPlayer(playerId: number): Promise<Purchase[]> {
    const now = this.clock.now();
    // Order matters: money states win, then the window, then the payment state.
    return this.prisma.$queryRaw<Purchase[]>`
      SELECT r.id AS "reservationId",
             o.id AS "orderId",
             f.name AS "offerName",
             r.quantity,
             o.amount_cents AS "amountCents",
             r.created_at AS "createdAt",
             r.expires_at AS "expiresAt",
             CASE
               WHEN o.status = 'paid' THEN 'paid'
               WHEN o.status = 'refund_required' THEN 'refund_required'
               WHEN r.status = 'expired' OR r.expires_at <= ${now}::timestamptz
                 THEN 'expired'
               WHEN o.status = 'pending' THEN 'awaiting_payment'
               WHEN o.status = 'failed' THEN 'payment_failed'
               ELSE 'reserved'
             END AS status
      FROM reservations r
      JOIN offers f ON f.id = r.offer_id
      LEFT JOIN orders o ON o.reservation_id = r.id
      WHERE r.player_id = ${playerId}::int
      ORDER BY r.created_at DESC, r.id`;
  }
}
