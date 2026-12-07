import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import type { OrderStatus, ReservationStatus } from '../common/statuses.js';
import { config } from '../config.js';
import {
  InventoryService,
  type HeldReservation,
} from '../inventory/inventory.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface Reserved {
  reservation: HeldReservation;
  /** The countdown is computed against this, not the browser clock. */
  serverTime: Date;
}

export interface ReservationDetails extends Reserved {
  offer: { id: number; name: string; priceCents: number };
  order: { id: string; status: OrderStatus; amountCents: number } | null;
}

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async reserve(
    playerId: number,
    offerId: number,
    quantity: number,
  ): Promise<Reserved> {
    const now = this.clock.now();
    const expiresAt = new Date(
      now.getTime() + config.reservationTtlSeconds * 1000,
    );

    // Do not make this buyer wait for the sweeper to free expired units.
    await this.inventory.expireDue(this.prisma, now, offerId);
    const reservation = await this.inventory.claim(this.prisma, {
      offerId,
      playerId,
      quantity,
      now,
      expiresAt,
    });

    if (!reservation) throw await this.whyRefused(offerId, now);
    return { reservation, serverTime: now };
  }

  /** A player can only see their own reservations. */
  async get(playerId: number, id: string): Promise<ReservationDetails> {
    const now = this.clock.now();
    const found = await this.prisma.reservation.findFirst({
      where: { id, playerId },
      include: { offer: true, order: true },
    });
    if (!found) throw new NotFoundException('Reservation not found');

    const { offer, order } = found;
    // The sweeper may not have run yet; the window is what counts.
    const lapsed = found.status === 'active' && found.expiresAt <= now;
    return {
      reservation: {
        id: found.id,
        offerId: found.offerId,
        quantity: found.quantity,
        status: lapsed ? 'expired' : (found.status as ReservationStatus),
        createdAt: found.createdAt,
        expiresAt: found.expiresAt,
      },
      offer: { id: offer.id, name: offer.name, priceCents: offer.priceCents },
      order: order && {
        id: order.id,
        status: order.status as OrderStatus,
        amountCents: order.amountCents,
      },
      serverTime: now,
    };
  }

  private async whyRefused(offerId: number, now: Date): Promise<HttpException> {
    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
    });
    if (!offer) return new NotFoundException('Offer not found');
    if (offer.opensAt > now) {
      return new ConflictException({
        code: 'NOT_OPEN',
        message: 'This drop has not opened yet',
      });
    }
    return new ConflictException({
      code: 'SOLD_OUT',
      message: 'Not enough units left',
    });
  }
}
