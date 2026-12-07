import { Injectable } from '@nestjs/common';
import type { ReservationStatus } from '../common/statuses.js';
import { Prisma } from '../generated/prisma/client.js';

export interface Claim {
  offerId: number;
  playerId: number;
  quantity: number;
  now: Date;
  expiresAt: Date;
}

export interface HeldReservation {
  id: string;
  offerId: number;
  quantity: number;
  status: ReservationStatus;
  createdAt: Date;
  expiresAt: Date;
}

/**
 * The only code that writes `offers.reserved` and `offers.sold`.
 *
 * Every method is a single SQL statement, so it is atomic on its own and can
 * also run inside a caller's transaction (`db`). Rows are always locked in the
 * order reservations, then offers.
 */
@Injectable()
export class InventoryService {
  /**
   * Takes the units and records the hold, or does nothing.
   *
   * The stock check lives in the WHERE clause of the UPDATE: Postgres locks the
   * offer row and re-checks the condition against the latest committed counters,
   * so two buyers can never both take the last unit.
   */
  async claim(
    db: Prisma.TransactionClient,
    { offerId, playerId, quantity, now, expiresAt }: Claim,
  ): Promise<HeldReservation | null> {
    const rows = await db.$queryRaw<HeldReservation[]>`
      WITH claimed AS (
        UPDATE offers SET reserved = reserved + ${quantity}::int
        WHERE id = ${offerId}::int
          AND opens_at <= ${now}::timestamptz
          AND stock - sold - reserved >= ${quantity}::int
        RETURNING id
      )
      INSERT INTO reservations
        (id, offer_id, player_id, quantity, status, created_at, expires_at)
      SELECT gen_random_uuid(), id, ${playerId}::int, ${quantity}::int, 'active',
             ${now}::timestamptz, ${expiresAt}::timestamptz
      FROM claimed
      RETURNING id, offer_id AS "offerId", quantity, status,
                created_at AS "createdAt", expires_at AS "expiresAt"`;
    return rows[0] ?? null;
  }

  /**
   * Turns a hold into a sale, but only while it is still inside its window.
   *
   * @returns false if the hold is no longer active or its window is over
   */
  async convert(
    db: Prisma.TransactionClient,
    reservationId: string,
    now: Date,
  ): Promise<boolean> {
    const rows = await db.$queryRaw<{ offerId: number }[]>`
      WITH converted AS (
        UPDATE reservations SET status = 'converted'
        WHERE id = ${reservationId}::uuid
          AND status = 'active'
          AND expires_at > ${now}::timestamptz
        RETURNING offer_id, quantity
      ),
      moved AS (
        UPDATE offers o
        SET reserved = o.reserved - c.quantity, sold = o.sold + c.quantity
        FROM converted c WHERE o.id = c.offer_id
      )
      SELECT offer_id AS "offerId" FROM converted`;
    return rows.length > 0;
  }

  /**
   * Expires every hold that is due and returns its units to the offer.
   *
   * Safe to run concurrently and repeatedly: only rows still `active` are
   * flipped, so units come back exactly once. Rows are locked in id order so two
   * runs cannot deadlock each other.
   *
   * @returns the number of units released
   */
  async expireDue(
    db: Prisma.TransactionClient,
    now: Date,
    offerId?: number,
  ): Promise<number> {
    const onlyOffer =
      offerId === undefined
        ? Prisma.empty
        : Prisma.sql`AND offer_id = ${offerId}::int`;

    const [{ released }] = await db.$queryRaw<{ released: number }[]>`
      WITH due AS (
        SELECT id FROM reservations
        WHERE status = 'active' AND expires_at <= ${now}::timestamptz ${onlyOffer}
        ORDER BY id
        FOR UPDATE
      ),
      expired AS (
        UPDATE reservations r SET status = 'expired'
        FROM due WHERE r.id = due.id
        RETURNING r.offer_id, r.quantity
      ),
      returned AS (
        UPDATE offers o SET reserved = o.reserved - x.quantity
        FROM (
          SELECT offer_id, SUM(quantity)::int AS quantity
          FROM expired GROUP BY offer_id
        ) x
        WHERE o.id = x.offer_id
      )
      SELECT COALESCE(SUM(quantity), 0)::int AS released FROM expired`;
    return released;
  }
}
