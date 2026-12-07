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
  type Claim,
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

    // Do not make this buyer wait for the sweeper to free expired units. It also
    // settles every due hold before the per-player limit is counted.
    await this.inventory.expireDue(this.prisma, now, offerId);

    const claim = { offerId, playerId, quantity, now, expiresAt };
    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
      select: { maxPerPlayer: true },
    });
    const max = offer?.maxPerPlayer ?? null;
    const reservation =
      max === null
        ? await this.inventory.claim(this.prisma, claim)
        : await this.claimWithinLimit(claim, max);

    if (!reservation) throw await this.whyRefused(offerId, now);
    return { reservation, serverTime: now };
  }

  /**
   * Counting what the player already has and then claiming is a read-then-write,
   * so requests from one player for one offer are serialised by an advisory lock
   * that lasts until the transaction ends. Other players do not wait for it.
   */
  private claimWithinLimit(
    claim: Claim,
    max: number,
  ): Promise<HeldReservation | null> {
    const { playerId, offerId, quantity, now } = claim;

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(${playerId}::int, ${offerId}::int)`;
        const [{ taken }] = await tx.$queryRaw<{ taken: number }[]>`
          SELECT COALESCE(SUM(quantity), 0)::int AS taken
          FROM reservations
          WHERE player_id = ${playerId}::int AND offer_id = ${offerId}::int
            AND (status = 'converted'
                 OR (status = 'active' AND expires_at > ${now}::timestamptz))`;
        if (taken + quantity > max) {
          throw new ConflictException({
            code: 'LIMIT_EXCEEDED',
            message: `This drop is limited to ${max} per player`,
          });
        }
        return this.inventory.claim(tx, claim);
      },
      // A busy drop queues for connections; wait rather than fail the buyer.
      { maxWait: 10_000, timeout: 10_000 },
    );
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
