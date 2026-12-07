import { Injectable } from '@nestjs/common';
import { config } from '../config.js';

export interface PaymentSessionRequest {
  orderId: string;
  amountCents: number;
  description: string;
  /** Where the provider sends the browser afterwards. Proves nothing. */
  returnUrl: string;
}

export interface PaymentSession {
  sessionId: string;
  payUrl: string;
}

@Injectable()
export class PaymentProviderClient {
  async createSession(
    request: PaymentSessionRequest,
  ): Promise<PaymentSession> {
    const response = await fetch(`${config.paymentProviderUrl}/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error(`Payment provider answered ${response.status}`);
    }

    const { sessionId, payUrl } = (await response.json()) as Partial<
      Record<keyof PaymentSession, unknown>
    >;
    if (typeof sessionId !== 'string' || typeof payUrl !== 'string') {
      throw new Error('Payment provider answered without a session');
    }
    return { sessionId, payUrl };
  }
}
