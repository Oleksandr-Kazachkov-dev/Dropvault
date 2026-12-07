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
import { CLOCK, type Clock } from '../src/clock/clock.js';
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

export async function createTestApp(
  clock: Clock,
): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CLOCK)
    .useValue(clock)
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
