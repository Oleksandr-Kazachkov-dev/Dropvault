import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  type RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { CLOCK, type Clock } from '../clock/clock.js';
import { config } from '../config.js';
import { verifySignature } from './signature.js';
import {
  PAYMENT_EVENT_TYPES,
  WebhooksService,
  type PaymentEvent,
  type WebhookReceipt,
} from './webhooks.service.js';

@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooks: WebhooksService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Post('payment')
  @HttpCode(200)
  async payment(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-mock-signature') signature: string | undefined,
  ): Promise<WebhookReceipt> {
    const nowSeconds = Math.floor(this.clock.now().getTime() / 1000);
    // Signature first, over the exact bytes received, before touching the data.
    if (
      !request.rawBody ||
      !verifySignature(
        request.rawBody,
        signature,
        config.webhookSecret,
        nowSeconds,
      )
    ) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const event = parseEvent(request.body);
    if (!event) return { received: true, ignored: true };
    return this.webhooks.handle(event);
  }
}

/** Returns null for event types this shop has no use for. */
function parseEvent(body: unknown): PaymentEvent | null {
  const { id, type, data } = (body ?? {}) as Partial<
    Record<keyof PaymentEvent, unknown>
  >;
  if (typeof id !== 'string' || !id || typeof type !== 'string') {
    throw new BadRequestException('Malformed payment event');
  }
  if (!PAYMENT_EVENT_TYPES.includes(type as PaymentEvent['type'])) return null;

  const { orderId, amountCents } = (data ?? {}) as Partial<
    Record<keyof PaymentEvent['data'], unknown>
  >;
  if (!isUUID(orderId) || !Number.isInteger(amountCents)) {
    throw new BadRequestException('Malformed payment event');
  }
  return body as PaymentEvent;
}
