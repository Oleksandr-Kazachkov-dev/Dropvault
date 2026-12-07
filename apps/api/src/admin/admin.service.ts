import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  purchaseStatusSql,
  type PurchaseStatus,
} from '../purchases/purchase-status.js';
import type { CreateOfferDto } from './dto/create-offer.dto.js';

export interface AdminOrder {
  orderId: string;
  player: string;
  offerName: string;
  quantity: number;
  amountCents: number;
  createdAt: Date;
  paidAt: Date | null;
  status: PurchaseStatus;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async createOffer(drop: CreateOfferDto): Promise<{ id: number }> {
    const game = await this.prisma.game.findUnique({
      where: { id: drop.gameId },
    });
    if (!game) throw new BadRequestException('Unknown game');

    // Field by field: `reserved` and `sold` must always start at zero.
    return this.prisma.offer.create({
      data: {
        gameId: drop.gameId,
        name: drop.name,
        category: drop.category,
        priceCents: drop.priceCents,
        stock: drop.stock,
        opensAt: drop.opensAt,
        maxPerPlayer: drop.maxPerPlayer ?? null,
      },
      select: { id: true },
    });
  }

  orders(): Promise<AdminOrder[]> {
    const now = this.clock.now();
    // SHORTCUT: the latest 200 orders only; add paging when the admin page
    // needs older history.
    return this.prisma.$queryRaw<AdminOrder[]>`
      SELECT o.id AS "orderId",
             p.username AS player,
             f.name AS "offerName",
             o.quantity,
             o.amount_cents AS "amountCents",
             o.created_at AS "createdAt",
             o.paid_at AS "paidAt",
             ${purchaseStatusSql(now)} AS status
      FROM orders o
      JOIN reservations r ON r.id = o.reservation_id
      JOIN players p ON p.id = o.player_id
      JOIN offers f ON f.id = o.offer_id
      ORDER BY o.created_at DESC, o.id
      LIMIT 200`;
  }
}
