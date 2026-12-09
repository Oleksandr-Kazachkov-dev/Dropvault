import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedDatabase } from '../src/seed/seed-database.js';
import {
  createOffer,
  createPlayers,
  createTestApp,
  FakeClock,
  FakePaymentProvider,
  resetDatabase,
  signWebhook,
  type TestPlayer,
} from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;

describe('API', () => {
  const clock = new FakeClock();
  const payments = new FakePaymentProvider();
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp(clock, payments);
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

  it('answers 400, not 500, to text and dates the database cannot store', async () => {
    const [admin] = await createPlayers(prisma, clock, 1, 'admin');
    await prisma.player.update({
      where: { id: admin.id },
      data: { isAdmin: true },
    });
    const { id: gameId } = await prisma.game.create({ data: { name: 'Alpha' } });
    const nul = 'a\u0000b';
    const ancient = '-271821-04-20T00:00:00Z';
    const create = (changes: object) =>
      http()
        .post('/api/admin/offers')
        .set('Cookie', admin.cookie)
        .send({
          gameId,
          name: 'Crate',
          category: 'bundle',
          priceCents: 100,
          stock: 1,
          opensAt: clock.now().toISOString(),
          ...changes,
        });

    const answers = {
      search: await http().get('/api/offers').query({ q: nul }),
      opensFrom: await http().get('/api/offers').query({ opensFrom: ancient }),
      opensTo: await http().get('/api/offers').query({ opensTo: ancient }),
      username: await http()
        .post('/api/auth/login')
        .send({ username: nul, password: 'x' }),
      dropName: await create({ name: nul }),
      dropDate: await create({ opensAt: ancient }),
    };

    const statuses = Object.fromEntries(
      Object.entries(answers).map(([input, { status }]) => [input, status]),
    );
    expect(statuses).toEqual({
      search: 400,
      opensFrom: 400,
      opensTo: 400,
      username: 400,
      dropName: 400,
      dropDate: 400,
    });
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
        maxPerPlayer: null,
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

    it('searches for % and _ as the characters themselves', async () => {
      const opensAt = new Date(clock.now().getTime() - 1000);
      await createOffer(prisma, clock, {
        game: 'Alpha',
        name: 'Gem 100% Pack',
        opensAt,
      });
      await createOffer(prisma, clock, {
        game: 'Alpha',
        name: 'Gem_Pack',
        opensAt,
      });

      expect(await names({ q: '%' })).toEqual(['Gem 100% Pack']);
      expect(await names({ q: 'Gem_' })).toEqual(['Gem_Pack']);
      expect(await names({ q: '\\' })).toEqual([]);
    });

    it('takes a date without a time as the whole day', async () => {
      const day = clock.now().toISOString().slice(0, 10);

      expect(await names({ opensFrom: day, opensTo: day })).toEqual([
        'Gem Pouch',
      ]);
      expect(await names({ opensTo: `${day}T11:00:00Z` })).toEqual([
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

    it('caps the units one player can hold or own on a limited drop', async () => {
      const offer = await createOffer(prisma, clock, { maxPerPlayer: 2 });
      const HOUR = 60 * 60 * 1000;

      expect((await reserve(offer.id, 2)).status).toBe(201);
      const over = await reserve(offer.id, 1);
      expect(over.status).toBe(409);
      expect(over.body.code).toBe('LIMIT_EXCEEDED');
      expect((await reserve(offer.id, 2, bob)).status).toBe(201);

      // A hold that expired no longer counts...
      clock.advance(HOUR);
      const again = await reserve(offer.id, 2);
      expect(again.status).toBe(201);

      // ...but units that were paid for count for good.
      await app
        .get(InventoryService)
        .convert(prisma, again.body.reservation.id, clock.now());
      clock.advance(HOUR);
      expect((await reserve(offer.id, 1)).body.code).toBe('LIMIT_EXCEEDED');
    });

    it('keeps the cap when one player fires requests in parallel', async () => {
      const offer = await createOffer(prisma, clock, { maxPerPlayer: 2 });

      const results = await Promise.all(
        Array.from({ length: 5 }, () => reserve(offer.id, 1)),
      );

      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 201, 409, 409, 409,
      ]);
      expect(
        await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } }),
      ).toMatchObject({ reserved: 2 });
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

  describe('checkout and purchases', () => {
    let alice: TestPlayer;
    let bob: TestPlayer;

    beforeEach(async () => {
      payments.down = false;
      payments.sessions = 0;
      [alice, bob] = await createPlayers(prisma, clock, 2);
    });

    const reserve = async (player: TestPlayer, name = 'Comet', quantity = 2) => {
      const offer = await createOffer(prisma, clock, { name });
      const response = await http()
        .post(`/api/offers/${offer.id}/reservations`)
        .set('Cookie', player.cookie)
        .send({ quantity });
      return response.body.reservation.id as string;
    };

    const checkout = (player: TestPlayer, reservationId: string) =>
      http()
        .post(`/api/reservations/${reservationId}/checkout`)
        .set('Cookie', player.cookie);

    const purchases = async (player: TestPlayer) =>
      (await http().get('/api/me/purchases').set('Cookie', player.cookie)).body;

    const webhook = (event: unknown, signed = signWebhook(event, clock.now())) =>
      http()
        .post('/api/webhooks/payment')
        .set('Content-Type', 'application/json')
        .set('X-Mock-Signature', signed.signature)
        .send(signed.body);

    const orderOf = (reservationId: string) =>
      prisma.order.findUniqueOrThrow({ where: { reservationId } });

    it('makes one order and one payment session however often checkout is asked', async () => {
      const id = await reserve(alice);

      const together = await Promise.all([
        checkout(alice, id),
        checkout(alice, id),
        checkout(alice, id),
      ]);
      const again = await checkout(alice, id);

      const urls = [...together, again].map((r) => r.body.payUrl);
      expect(again.status).toBe(200);
      expect(new Set(urls).size).toBe(1);
      expect(urls[0]).toMatch(/^http:\/\/pay\.test\/pay\/sess_/);
      expect(await prisma.order.count()).toBe(1);
      expect(await orderOf(id)).toMatchObject({
        status: 'pending',
        amountCents: 1000,
        paymentUrl: urls[0],
      });
    });

    it('does not check out a reservation that is expired or not yours', async () => {
      const id = await reserve(alice);

      expect((await checkout(bob, id)).status).toBe(404);
      clock.advance(60 * 60 * 1000);
      const late = await checkout(alice, id);

      expect(late.status).toBe(409);
      expect(late.body.code).toBe('RESERVATION_EXPIRED');
      expect(await prisma.order.count()).toBe(0);
    });

    it('lets the player retry when the payment provider is unreachable', async () => {
      const id = await reserve(alice);
      payments.down = true;

      expect((await checkout(alice, id)).status).toBe(502);
      expect(await orderOf(id)).toMatchObject({
        status: 'pending',
        paymentUrl: null,
      });
      payments.down = false;
      expect((await checkout(alice, id)).status).toBe(200);
    });

    it('keeps the hold after a failed payment and reopens the same payment page', async () => {
      const id = await reserve(alice);
      const { payUrl } = (await checkout(alice, id)).body;
      const order = await orderOf(id);
      const data = { orderId: order.id, amountCents: order.amountCents };

      await webhook({ id: 'evt_f', type: 'payment.failed', data });

      expect((await orderOf(id)).status).toBe('failed');
      expect((await purchases(alice))[0].status).toBe('payment_failed');
      expect((await checkout(alice, id)).body.payUrl).toBe(payUrl);
      expect((await orderOf(id)).status).toBe('pending');

      await webhook({ id: 'evt_s', type: 'payment.succeeded', data });
      await webhook({ id: 'evt_f2', type: 'payment.failed', data });

      expect((await purchases(alice))[0].status).toBe('paid');
      expect((await checkout(alice, id)).body.code).toBe('ALREADY_PAID');
    });

    it('changes nothing for a webhook the provider did not sign', async () => {
      const id = await reserve(alice);
      await checkout(alice, id);
      const order = await orderOf(id);
      const event = {
        id: 'evt_1',
        type: 'payment.succeeded',
        data: { orderId: order.id, amountCents: order.amountCents },
      };
      const genuine = signWebhook(event, clock.now());
      const forged = [
        signWebhook(event, clock.now(), 'guessed-secret'),
        { ...genuine, signature: '' },
        { ...genuine, body: genuine.body.replace('evt_1', 'evt_2') },
        signWebhook(event, new Date(clock.now().getTime() - 6 * 60_000)),
      ];

      for (const signed of forged) {
        expect((await webhook(event, signed)).status).toBe(401);
      }

      expect(await prisma.webhookEvent.count()).toBe(0);
      expect((await orderOf(id)).status).toBe('pending');
    });

    it('does not accept a wrong amount, and ignores events it has no use for', async () => {
      const id = await reserve(alice);
      await checkout(alice, id);
      const order = await orderOf(id);
      const event = (amountCents: unknown, orderId: unknown = order.id) => ({
        id: 'evt_1',
        type: 'payment.succeeded',
        data: { orderId, amountCents },
      });

      expect((await webhook(event(1))).status).toBe(400);
      expect((await webhook(event(1000, 'not-a-uuid'))).status).toBe(400);
      expect((await webhook({ nothing: true })).status).toBe(400);
      expect((await orderOf(id)).status).toBe('pending');
      expect(await prisma.webhookEvent.count()).toBe(0);

      const otherType = await webhook({ id: 'evt_2', type: 'charge.updated' });
      const noOrder = await webhook(event(1000, randomUUID()));

      expect(otherType.body).toEqual({ received: true, ignored: true });
      expect(noOrder.body).toEqual({ received: true, ignored: true });
    });

    it('answers 400, not 500, to a signed event the database cannot store', async () => {
      const id = await reserve(alice);
      await checkout(alice, id);
      const order = await orderOf(id);
      const event = (changes: object, eventId = 'evt_1') => ({
        id: eventId,
        type: 'payment.failed',
        data: { orderId: order.id, amountCents: order.amountCents },
        ...changes,
      });

      const statuses = {
        nulInId: (await webhook(event({}, 'evt_\u0000x'))).status,
        nulElsewhere: (await webhook(event({ note: 'a\u0000b' }))).status,
        idTooLong: (await webhook(event({}, `evt_${'e'.repeat(256)}`))).status,
      };

      expect(statuses).toEqual({
        nulInId: 400,
        nulElsewhere: 400,
        idTooLong: 400,
      });
      expect(await prisma.webhookEvent.count()).toBe(0);
      expect((await orderOf(id)).status).toBe('pending');
    });

    it('shows players their own purchases only, newest first', async () => {
      const first = await reserve(alice, 'Comet', 1);
      clock.advance(1000);
      const second = await reserve(alice, 'Nova', 2);
      await checkout(alice, second);
      await reserve(bob, 'Quasar', 3);

      const mine = await purchases(alice);

      expect(mine).toMatchObject([
        {
          reservationId: second,
          offerName: 'Nova',
          quantity: 2,
          amountCents: 1000,
          status: 'awaiting_payment',
        },
        {
          reservationId: first,
          offerName: 'Comet',
          quantity: 1,
          orderId: null,
          status: 'reserved',
        },
      ]);
      expect(await purchases(bob)).toMatchObject([{ offerName: 'Quasar' }]);
      expect((await http().get('/api/me/purchases')).status).toBe(401);
      clock.advance(60 * 60 * 1000);
      const later = await purchases(alice);
      expect(later.map((p: { status: string }) => p.status)).toEqual([
        'expired',
        'expired',
      ]);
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

    it('takes the login as JSON only, so a form on another site cannot post it', async () => {
      const form = await http()
        .post('/api/auth/login')
        .set('Origin', 'https://other.example')
        .type('form')
        .send({ username: 'alice', password: 'alice-pass' });

      expect(form.status).toBe(415);
      expect(form.headers['set-cookie']).toBeUndefined();
      expect((await login('alice', 'alice-pass')).status).toBe(200);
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

  describe('admin', () => {
    let admin: TestPlayer;
    let alice: TestPlayer;
    let gameId: number;

    beforeEach(async () => {
      [admin] = await createPlayers(prisma, clock, 1, 'admin');
      [alice] = await createPlayers(prisma, clock, 1, 'alice');
      await prisma.player.update({
        where: { id: admin.id },
        data: { isAdmin: true },
      });
      gameId = (await prisma.game.create({ data: { name: 'Alpha' } })).id;
    });

    const drop = (changes: object = {}) => ({
      gameId,
      name: 'Midnight Crate',
      category: 'bundle',
      priceCents: 1299,
      stock: 5,
      opensAt: new Date(clock.now().getTime() + 60_000).toISOString(),
      maxPerPlayer: 2,
      ...changes,
    });
    const create = (body: object, player = admin) =>
      http()
        .post('/api/admin/offers')
        .set('Cookie', player.cookie)
        .send(body);
    const orders = (player = admin) =>
      http().get('/api/admin/orders').set('Cookie', player.cookie);

    it('is closed to visitors and ordinary players', async () => {
      expect((await http().get('/api/admin/orders')).status).toBe(401);
      expect(
        (await http().post('/api/admin/offers').send(drop())).status,
      ).toBe(401);
      expect((await orders(alice)).status).toBe(403);
      expect((await create(drop(), alice)).status).toBe(403);
      expect(await prisma.offer.count()).toBe(0);
    });

    it('creates a drop that players then see, accepting only valid fields', async () => {
      for (const bad of [
        { gameId: 999 },
        { name: '   ' },
        { category: 'pet' },
        { priceCents: 0 },
        { stock: 0 },
        { stock: 2.5 },
        { opensAt: 'soon' },
        { opensAt: undefined },
        { maxPerPlayer: 0 },
      ]) {
        const response = await create(drop(bad));
        expect(response.status, JSON.stringify(bad)).toBe(400);
      }

      const made = await create(drop({ sold: 5, reserved: 5 }));

      expect(made.status).toBe(201);
      const listed = (await http().get('/api/offers')).body.offers;
      expect(listed).toEqual([
        expect.objectContaining({
          id: made.body.id,
          name: 'Midnight Crate',
          stock: 5,
          available: 5,
          maxPerPlayer: 2,
        }),
      ]);
    });

    it('lists every order with its player and status', async () => {
      const offer = await createOffer(prisma, clock, { name: 'Comet' });
      const held = await http()
        .post(`/api/offers/${offer.id}/reservations`)
        .set('Cookie', alice.cookie)
        .send({ quantity: 2 });
      await http()
        .post(`/api/reservations/${held.body.reservation.id}/checkout`)
        .set('Cookie', alice.cookie);

      const before = await orders();
      clock.advance(60 * 60 * 1000);
      const after = await orders();

      expect(before.body).toEqual([
        {
          orderId: expect.any(String),
          player: 'alice-0',
          offerName: 'Comet',
          quantity: 2,
          amountCents: 1000,
          createdAt: expect.any(String),
          paidAt: null,
          status: 'awaiting_payment',
        },
      ]);
      expect(after.body[0].status).toBe('expired');
    });
  });
});
