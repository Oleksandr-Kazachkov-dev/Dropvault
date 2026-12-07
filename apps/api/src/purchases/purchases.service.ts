import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { purchaseStatusSql, type PurchaseStatus } from './purchase-status.js';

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
    return this.prisma.$queryRaw<Purchase[]>`
      SELECT r.id AS "reservationId",
             o.id AS "orderId",
             f.name AS "offerName",
             r.quantity,
             o.amount_cents AS "amountCents",
             r.created_at AS "createdAt",
             r.expires_at AS "expiresAt",
             ${purchaseStatusSql(now)} AS status
      FROM reservations r
      JOIN offers f ON f.id = r.offer_id
      LEFT JOIN orders o ON o.reservation_id = r.id
      WHERE r.player_id = ${playerId}::int
      ORDER BY r.created_at DESC, r.id`;
  }
}
