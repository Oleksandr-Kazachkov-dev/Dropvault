import { createHmac, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  hashSessionToken,
  newSessionToken,
  SESSION_COOKIE,
} from '../src/auth/session-token.js';
import { PaymentProviderClient } from '../src/checkout/payment-provider.client.js';
import { CLOCK, type Clock } from '../src/clock/clock.js';
import { config } from '../src/config.js';
import type { Offer } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

export const TEST_START = '2026-06-01T12:00:00.000Z';

/** A clock that only moves when the test says so. */
export class FakeClock implements Clock {
  private time = Date.parse(TEST_START);

  now(): Date {
    return new Date(this.time);
  }

  reset(): void {
    this.time = Date.parse(TEST_START);
  }

  advance(milliseconds: number): void {
    this.time += milliseconds;
  }
}

/** Stands in for the mock provider service; `down` simulates an outage. */
export class FakePaymentProvider {
  down = false;
  sessions = 0;

  createSession(): Promise<{ sessionId: string; payUrl: string }> {
    if (this.down) return Promise.reject(new Error('connect ECONNREFUSED'));
    const sessionId = `sess_${randomUUID()}`;
    this.sessions += 1;
    return Promise.resolve({
      sessionId,
      payUrl: `http://pay.test/pay/${sessionId}`,
    });
  }
}

/** Signs an event the way the payment provider does. */
export function signWebhook(
  event: unknown,
  signedAt: Date,
  secret = config.webhookSecret,
): { body: string; signature: string } {
  const body = JSON.stringify(event);
  const t = Math.floor(signedAt.getTime() / 1000);
  const v1 = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  return { body, signature: `t=${t},v1=${v1}` };
}

export async function createTestApp(
  clock: Clock,
  payments = new FakePaymentProvider(),
): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CLOCK)
    .useValue(clock)
    .overrideProvider(PaymentProviderClient)
    .useValue(payments)
    .compile();
  const app = module.createNestApplication<INestApplication<App>>({
    rawBody: true,
  });
  configureApp(app);
  await app.init();
  return app;
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRaw`
    TRUNCATE webhook_events, orders, reservations, offers, games, sessions, players
    RESTART IDENTITY CASCADE`;
}

export interface TestPlayer {
  id: number;
  cookie: string;
}

/** Players with a live session each, without going through password login. */
export async function createPlayers(
  prisma: PrismaService,
  clock: Clock,
  count: number,
  prefix = 'player',
): Promise<TestPlayer[]> {
  const players = await prisma.player.createManyAndReturn({
    data: Array.from({ length: count }, (_, i) => ({
      username: `${prefix}-${i}`,
      passwordHash: 'unused',
      displayName: `${prefix} ${i}`,
    })),
    select: { id: true },
  });
  const sessions = players.map(({ id }) => ({ id, token: newSessionToken() }));
  const expiresAt = new Date(clock.now().getTime() + 24 * 60 * 60 * 1000);
  await prisma.session.createMany({
    data: sessions.map(({ id, token }) => ({
      tokenHash: hashSessionToken(token),
      playerId: id,
      expiresAt,
    })),
  });
  return sessions.map(({ id, token }) => ({
    id,
    cookie: `${SESSION_COOKIE}=${token}`,
  }));
}

/** An offer that is already open unless the test says otherwise. */
export async function createOffer(
  prisma: PrismaService,
  clock: Clock,
  overrides: Partial<Omit<Offer, 'id' | 'gameId'>> & { game?: string } = {},
): Promise<Offer> {
  const { game = 'Test Game', ...fields } = overrides;
  const { id: gameId } = await prisma.game.upsert({
    where: { name: game },
    create: { name: game },
    update: {},
  });
  return prisma.offer.create({
    data: {
      gameId,
      name: 'Test Offer',
      category: 'skin',
      priceCents: 500,
      opensAt: new Date(clock.now().getTime() - 60_000),
      stock: 10,
      ...fields,
    },
  });
}
