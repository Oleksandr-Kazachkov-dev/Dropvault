import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createOffer,
  createPlayers,
  createTestApp,
  FakeClock,
  resetDatabase,
  type TestPlayer,
} from './helpers.js';

// Required proof: confirmed and held units never exceed stock.
describe('No oversell', () => {
  const clock = new FakeClock();
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createTestApp(clock);
    prisma = app.get(PrismaService);
    // A real listening server, so the requests really arrive in parallel.
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  async function reserve(offerId: number, player: TestPlayer, quantity: number) {
    const response = await fetch(
      `${baseUrl}/api/offers/${offerId}/reservations`,
      {
        method: 'POST',
        headers: { cookie: player.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ quantity }),
      },
    );
    const body = (await response.json()) as { code?: string };
    return { status: response.status, code: body.code, quantity };
  }

  async function race(
    quantityFor: (index: number) => number,
    limit: { maxPerPlayer?: number } = {},
  ) {
    const offer = await createOffer(prisma, clock, { stock: 20, ...limit });
    const players = await createPlayers(prisma, clock, 200);

    const results = await Promise.all(
      players.map((player, i) => reserve(offer.id, player, quantityFor(i))),
    );

    return {
      won: results.filter((result) => result.status === 201),
      lost: results.filter((result) => result.status !== 201),
      offer: await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } }),
      holds: await prisma.reservation.findMany({
        where: { offerId: offer.id, status: 'active' },
      }),
    };
  }

  it('gives exactly 20 of 200 parallel players a unit of a 20-unit offer', async () => {
    const { won, lost, offer, holds } = await race(() => 1);

    expect(won).toHaveLength(20);
    expect(lost).toHaveLength(180);
    expect(new Set(lost.map((r) => `${r.status} ${r.code}`))).toEqual(
      new Set(['409 SOLD_OUT']),
    );
    expect(offer.reserved).toBe(20);
    expect(offer.sold).toBe(0);
    expect(holds).toHaveLength(20);
    expect(new Set(holds.map((hold) => hold.playerId)).size).toBe(20);
  });

  // The limit check runs in a transaction, which holds a connection for longer.
  it('stays exact, with no errors, when the drop also has a per-player limit', async () => {
    const { won, lost, offer } = await race(() => 1, { maxPerPlayer: 2 });

    expect(won).toHaveLength(20);
    expect(new Set(lost.map((r) => `${r.status} ${r.code}`))).toEqual(
      new Set(['409 SOLD_OUT']),
    );
    expect(offer.reserved).toBe(20);
  });

  it('keeps 1-3 unit reservations all-or-nothing in the same race', async () => {
    const { won, lost, offer, holds } = await race((i) => 1 + (i % 3));

    const unitsWon = won.reduce((sum, result) => sum + result.quantity, 0);
    expect(unitsWon).toBe(20);
    expect(offer.reserved).toBe(20);
    expect(holds.reduce((sum, hold) => sum + hold.quantity, 0)).toBe(20);
    expect(holds).toHaveLength(won.length);
    expect(new Set(lost.map((r) => r.status))).toEqual(new Set([409]));
  });
});
