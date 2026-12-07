import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { config } from '../config.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PaymentProviderClient,
  type PaymentSession,
  type PaymentSessionRequest,
} from './payment-provider.client.js';

const alreadyPaid = () =>
  new ConflictException({
    code: 'ALREADY_PAID',
    message: 'This reservation is already paid',
  });

const expired = () =>
  new ConflictException({
    code: 'RESERVATION_EXPIRED',
    message: 'This reservation has expired',
  });

/** Starts a payment. Confirming it is the webhook's job alone. */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: PaymentProviderClient,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Safe to repeat: a reservation has one order and one payment page. */
  async checkout(
    playerId: number,
    reservationId: string,
  ): Promise<{ payUrl: string }> {
    const now = this.clock.now();
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: reservationId, playerId },
      include: { offer: true, order: true },
    });
    if (!reservation) throw new NotFoundException('Reservation not found');
    if (reservation.order?.status === 'paid') throw alreadyPaid();
    if (reservation.status !== 'active' || reservation.expiresAt <= now) {
      throw expired();
    }

    const { offer, offerId, quantity } = reservation;
    // ON CONFLICT DO NOTHING on reservation_id: parallel clicks make one order.
    await this.prisma.order.createMany({
      data: {
        reservationId,
        playerId,
        offerId,
        quantity,
        amountCents: offer.priceCents * quantity,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      },
      skipDuplicates: true,
    });
    await this.prisma.order.updateMany({
      where: { reservationId, status: 'failed' },
      data: { status: 'pending', updatedAt: now },
    });

    const order = await this.prisma.order.findUniqueOrThrow({
      where: { reservationId },
    });
    if (order.status === 'paid') throw alreadyPaid();
    if (order.status === 'refund_required') throw expired();
    if (order.paymentUrl) return { payUrl: order.paymentUrl };

    const session = await this.createSession({
      orderId: order.id,
      amountCents: order.amountCents,
      description: `${quantity} x ${offer.name}`,
      returnUrl: `${config.webPublicUrl}/checkout/return?reservation=${reservationId}`,
    });
    // Keep the first session if another request got here before this one.
    await this.prisma.order.updateMany({
      where: { id: order.id, paymentSessionId: null },
      data: {
        paymentSessionId: session.sessionId,
        paymentUrl: session.payUrl,
        updatedAt: now,
      },
    });
    const stored = await this.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    return { payUrl: stored.paymentUrl! };
  }

  private async createSession(
    request: PaymentSessionRequest,
  ): Promise<PaymentSession> {
    try {
      return await this.provider.createSession(request);
    } catch (error) {
      this.logger.error('Creating a payment session failed', error);
      throw new BadGatewayException({
        code: 'PAYMENT_UNAVAILABLE',
        message: 'The payment provider is not reachable, please try again',
      });
    }
  }
}
