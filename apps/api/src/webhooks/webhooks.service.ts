import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import type { Order, Prisma } from '../generated/prisma/client.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const PAYMENT_EVENT_TYPES = [
  'payment.succeeded',
  'payment.failed',
] as const;

export interface PaymentEvent {
  id: string;
  type: (typeof PAYMENT_EVENT_TYPES)[number];
  data: { orderId: string; amountCents: number };
}

export interface WebhookReceipt {
  received: true;
  duplicate?: true;
  ignored?: true;
}

/**
 * The only place a purchase gets confirmed.
 *
 * Idempotent twice over: an event id is processed once (primary key on
 * webhook_events), and every state change is conditional on the current state.
 * `paid` and `refund_required` are final, so no later event, whatever its id,
 * can move stock twice. A `failed` order can still be paid.
 */
@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  handle(event: PaymentEvent): Promise<WebhookReceipt> {
    const now = this.clock.now();

    // One transaction: if anything fails the event is not recorded either, and
    // the provider's retry is processed from scratch.
    return this.prisma.$transaction(async (tx): Promise<WebhookReceipt> => {
      const recorded = await tx.webhookEvent.createMany({
        data: {
          eventId: event.id,
          type: event.type,
          payload: event as unknown as Prisma.InputJsonValue,
          receivedAt: now,
        },
        skipDuplicates: true,
      });
      if (recorded.count === 0) return { received: true, duplicate: true };

      const order = await tx.order.findUnique({
        where: { id: event.data.orderId },
      });
      if (!order) return { received: true, ignored: true };
      if (order.amountCents !== event.data.amountCents) {
        throw new BadRequestException('Amount does not match the order');
      }

      if (event.type === 'payment.succeeded') {
        await this.settle(tx, order, now);
      } else {
        // The hold stays until it expires, so the player can try again.
        await tx.order.updateMany({
          where: { id: order.id, status: 'pending' },
          data: { status: 'failed', updatedAt: now },
        });
      }
      return { received: true };
    });
  }

  private async settle(
    tx: Prisma.TransactionClient,
    order: Order,
    now: Date,
  ): Promise<void> {
    const unpaid = { id: order.id, status: { in: ['pending', 'failed'] } };

    if (await this.inventory.convert(tx, order.reservationId, now)) {
      await tx.order.updateMany({
        where: unpaid,
        data: { status: 'paid', paidAt: now, updatedAt: now },
      });
      return;
    }

    const reservation = await tx.reservation.findUniqueOrThrow({
      where: { id: order.reservationId },
    });
    if (reservation.status === 'converted') return; // an earlier event paid it

    // Too late: the window is over and the units may already be someone
    // else's. Never take stock again; the money has to go back.
    await this.inventory.expireDue(tx, now, reservation.offerId);
    await tx.order.updateMany({
      where: unpaid,
      data: { status: 'refund_required', updatedAt: now },
    });
  }
}
