import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedDatabase } from '../src/seed/seed-database.js';
import { createTestApp, FakeClock, resetDatabase } from './helpers.js';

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
