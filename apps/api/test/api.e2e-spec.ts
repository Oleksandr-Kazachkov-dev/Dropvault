import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedDatabase } from '../src/seed/seed-database.js';
import {
  createOffer,
  createPlayers,
  createTestApp,
  FakeClock,
  resetDatabase,
  type TestPlayer,
} from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;

describe('API', () => {
  const clock = new FakeClock();
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp(clock);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    clock.reset();
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports healthy once it can query the database', async () => {
    const response = await http().get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  describe('seed', () => {
    it('creates 3 players, 2 games and 40 offers, and leaves a filled shop alone', async () => {
      await seedDatabase(prisma, clock.now());

      const now = clock.now();
      const inTenMinutes = new Date(now.getTime() + 10 * 60_000);
      // At least one drop opens while someone is watching.
      expect(
        await prisma.offer.count({
          where: { opensAt: { gt: now, lte: inTenMinutes } },
        }),
      ).toBeGreaterThanOrEqual(1);
      expect(
        await prisma.offer.count({ where: { opensAt: { lte: now } } }),
      ).toBe(24);
      const demoOffer = await prisma.offer.findFirstOrThrow({
        where: { stock: 20, name: 'Deep Space Bundle' },
      });
      expect(demoOffer.opensAt.getTime()).toBeLessThan(now.getTime());
      await prisma.offer.updateMany({ data: { stock: 999 } });

      await seedDatabase(prisma, clock.now());

      expect(await prisma.player.count()).toBe(3);
      expect(await prisma.game.count()).toBe(2);
      expect(await prisma.offer.count()).toBe(40);
      expect(await prisma.offer.count({ where: { stock: 999 } })).toBe(40);
    });
  });

  describe('offer catalog', () => {
    beforeEach(async () => {
      const now = clock.now().getTime();
      await createOffer(prisma, clock, {
        game: 'Alpha',
        name: 'Dragon Skin',
        category: 'skin',
        opensAt: new Date(now - DAY),
        stock: 10,
        sold: 3,
        reserved: 2,
      });
      await createOffer(prisma, clock, {
        game: 'Alpha',
        name: 'Gem Pouch',
        category: 'currency_pack',
        opensAt: new Date(now - 60_000),
        stock: 5,
        sold: 3,
        reserved: 2,
      });
      await createOffer(prisma, clock, {
        game: 'Beta',
        name: 'Dragon Bundle',
        category: 'bundle',
        opensAt: new Date(now + 3 * DAY),
      });
    });

    const names = async (query: Record<string, string> = {}) => {
      const response = await http().get('/api/offers').query(query);
      expect(response.status).toBe(200);
      return response.body.offers.map((offer: { name: string }) => offer.name);
    };

    it('lists drops by opening time with what is still available', async () => {
      const response = await http().get('/api/offers');

      expect(response.body.serverTime).toBe(clock.now().toISOString());
      expect(response.body.offers[0]).toEqual({
        id: expect.any(Number),
        name: 'Dragon Skin',
        game: { id: expect.any(Number), name: 'Alpha' },
        category: 'skin',
        priceCents: 500,
        opensAt: new Date(clock.now().getTime() - DAY).toISOString(),
        stock: 10,
        available: 5,
      });
      expect(await names()).toEqual([
        'Dragon Skin',
        'Gem Pouch',
        'Dragon Bundle',
      ]);
    });

    it('searches by name and combines the game, category and date filters', async () => {
      const today = clock.now();
      const tomorrow = new Date(today.getTime() + DAY);
      const { id: alpha } = await prisma.game.findUniqueOrThrow({
        where: { name: 'Alpha' },
      });

      expect(await names({ q: 'dRaGoN' })).toEqual([
        'Dragon Skin',
        'Dragon Bundle',
      ]);
      expect(await names({ gameId: String(alpha) })).toEqual([
        'Dragon Skin',
        'Gem Pouch',
      ]);
      expect(await names({ category: 'bundle' })).toEqual(['Dragon Bundle']);
      expect(await names({ opensFrom: tomorrow.toISOString() })).toEqual([
        'Dragon Bundle',
      ]);
      expect(await names({ opensTo: today.toISOString() })).toEqual([
        'Dragon Skin',
        'Gem Pouch',
      ]);
      expect(await names({ q: 'dragon', gameId: String(alpha) })).toEqual([
        'Dragon Skin',
      ]);
    });

    it('shows only drops that are open and not sold out when liveOnly is set', async () => {
      expect(await names({ liveOnly: 'true' })).toEqual(['Dragon Skin']);
      expect(await names({ liveOnly: 'false' })).toHaveLength(3);
    });

    it('rejects filters it does not understand', async () => {
      for (const query of [
        { category: 'weapon' },
        { opensFrom: 'yesterday' },
        { gameId: 'alpha' },
        { gameId: '99999999999' },
        { liveOnly: 'maybe' },
      ]) {
        const response = await http().get('/api/offers').query(query);
        expect(response.status, JSON.stringify(query)).toBe(400);
      }
    });

    it('lists the games for the filter', async () => {
      const response = await http().get('/api/games');

      expect(response.body).toEqual([
        { id: expect.any(Number), name: 'Alpha' },
        { id: expect.any(Number), name: 'Beta' },
      ]);
    });
  });

  describe('reservations', () => {
    let alice: TestPlayer;
    let bob: TestPlayer;

    beforeEach(async () => {
      [alice, bob] = await createPlayers(prisma, clock, 2);
    });

    const reserve = (offerId: number, quantity: unknown, player = alice) =>
      http()
        .post(`/api/offers/${offerId}/reservations`)
        .set('Cookie', player.cookie)
        .send({ quantity });

    it('cannot reserve a drop before it opens', async () => {
      const offer = await createOffer(prisma, clock, {
        opensAt: new Date(clock.now().getTime() + 1000),
      });

      const early = await reserve(offer.id, 1);

      expect(early.status).toBe(409);
      expect(early.body.code).toBe('NOT_OPEN');
      expect(await prisma.reservation.count()).toBe(0);
      clock.advance(1000);
      expect((await reserve(offer.id, 1)).status).toBe(201);
    });

    it('holds 1 to 3 units of an existing offer for a logged-in player', async () => {
      const offer = await createOffer(prisma, clock);

      for (const quantity of [0, 4, 1.5, '2', undefined]) {
        const response = await reserve(offer.id, quantity);
        expect(response.status, String(quantity)).toBe(400);
      }
      expect((await reserve(999, 1)).status).toBe(404);
      expect((await reserve(99_999_999_999, 1)).status).toBe(400);
      expect(
        (await http().post(`/api/offers/${offer.id}/reservations`)).status,
      ).toBe(401);
      expect(await prisma.reservation.count()).toBe(0);
    });

    it('shows a reservation to its own player only, as expired once its window ends', async () => {
      const offer = await createOffer(prisma, clock, { name: 'Comet' });
      const { id } = (await reserve(offer.id, 2)).body.reservation;
      const read = (player: TestPlayer, reservationId = id) =>
        http()
          .get(`/api/reservations/${reservationId}`)
          .set('Cookie', player.cookie);

      const own = await read(alice);

      expect(own.body.reservation).toMatchObject({
        id,
        quantity: 2,
        status: 'active',
      });
      expect(own.body.offer).toMatchObject({ name: 'Comet', priceCents: 500 });
      expect((await read(bob)).status).toBe(404);
      expect((await read(alice, 'not-a-uuid')).status).toBe(400);
      clock.advance(60 * 60 * 1000);
      expect((await read(alice)).body.reservation.status).toBe('expired');
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await seedDatabase(prisma, clock.now());
    });

    const login = (username: string, password: string) =>
      http().post('/api/auth/login').send({ username, password });

    it('logs a seeded player in with an httpOnly cookie and remembers them', async () => {
      const response = await login('alice', 'alice-pass');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ username: 'alice', isAdmin: false });
      const cookie = response.headers['set-cookie'][0];
      expect(cookie).toMatch(/^dv_session=[^;]+;.*HttpOnly/);

      const me = await http().get('/api/auth/me').set('Cookie', cookie);
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({ username: 'alice' });
      expect(me.body).not.toHaveProperty('passwordHash');
    });

    it('rejects a wrong password and an unknown player the same way', async () => {
      const wrongPassword = await login('alice', 'nope');
      const unknownPlayer = await login('mallory', 'nope');

      expect(wrongPassword.status).toBe(401);
      expect(unknownPlayer.status).toBe(401);
      expect(unknownPlayer.body).toEqual(wrongPassword.body);
    });

    it('rejects a missing session and one that has expired', async () => {
      const cookie = (await login('bob', 'bob-pass')).headers['set-cookie'][0];

      expect((await http().get('/api/auth/me')).status).toBe(401);
      clock.advance(8 * DAY);
      expect(
        (await http().get('/api/auth/me').set('Cookie', cookie)).status,
      ).toBe(401);
    });

    it('ends the session on logout', async () => {
      const cookie = (await login('bob', 'bob-pass')).headers['set-cookie'][0];

      const logout = await http().post('/api/auth/logout').set('Cookie', cookie);

      expect(logout.status).toBe(204);
      expect(
        (await http().get('/api/auth/me').set('Cookie', cookie)).status,
      ).toBe(401);
    });
  });
});
