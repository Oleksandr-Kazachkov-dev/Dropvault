import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { config } from '../src/config.js';
import { ExpirySweeper } from '../src/inventory/expiry.sweeper.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createOffer,
  createPlayers,
  createTestApp,
  FakeClock,
  resetDatabase,
  type TestPlayer,
} from './helpers.js';

const TTL = config.reservationTtlSeconds * 1000;

// Required proof: the same result every run, with a controlled clock and no
// real waiting.
describe('Expiry and duplicate webhook', () => {
  const clock = new FakeClock();
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let alice: TestPlayer;
  let bob: TestPlayer;

  beforeAll(async () => {
    app = await createTestApp(clock);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    clock.reset();
    await resetDatabase(prisma);
    [alice, bob] = await createPlayers(prisma, clock, 2);
  });

  afterAll(async () => {
    await app.close();
  });

  const reserve = (player: TestPlayer, offerId: number, quantity: number) =>
    request(app.getHttpServer())
      .post(`/api/offers/${offerId}/reservations`)
      .set('Cookie', player.cookie)
      .send({ quantity });

  const sweep = () => app.get(ExpirySweeper).sweep();

  const counters = (offerId: number) =>
    prisma.offer.findUniqueOrThrow({
      where: { id: offerId },
      select: { reserved: true, sold: true },
    });

  const holdStatus = async (id: string) =>
    (await prisma.reservation.findUniqueOrThrow({ where: { id } })).status;

  it('returns the units of an unpaid reservation when its window ends', async () => {
    const offer = await createOffer(prisma, clock, { stock: 5 });
    const held = await reserve(alice, offer.id, 3);
    expect(held.status).toBe(201);
    expect(held.body.reservation.expiresAt).toBe(
      new Date(clock.now().getTime() + TTL).toISOString(),
    );

    clock.advance(TTL - 1);
    await sweep();
    expect(await counters(offer.id)).toEqual({ reserved: 3, sold: 0 });
    expect((await reserve(bob, offer.id, 3)).status).toBe(409);

    clock.advance(1);
    await sweep();

    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 0 });
    expect(await holdStatus(held.body.reservation.id)).toBe('expired');
    expect((await reserve(bob, offer.id, 3)).status).toBe(201);
  });

  it('frees expired units for the next player even before any sweep', async () => {
    const offer = await createOffer(prisma, clock, { stock: 3 });
    const held = await reserve(alice, offer.id, 3);

    clock.advance(TTL);
    const next = await reserve(bob, offer.id, 3);

    expect(next.status).toBe(201);
    expect(await holdStatus(held.body.reservation.id)).toBe('expired');
    expect(await counters(offer.id)).toEqual({ reserved: 3, sold: 0 });
  });

  it('returns the units only once, however often expiry runs', async () => {
    const offer = await createOffer(prisma, clock, { stock: 5 });
    await reserve(alice, offer.id, 2);
    await reserve(bob, offer.id, 1);
    clock.advance(TTL);

    await Promise.all([sweep(), reserve(bob, offer.id, 1)]);
    await sweep();

    expect(await counters(offer.id)).toEqual({ reserved: 1, sold: 0 });
  });
});
