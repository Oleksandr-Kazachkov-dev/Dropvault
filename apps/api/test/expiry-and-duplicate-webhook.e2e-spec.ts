import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { config } from '../src/config.js';
import { ExpirySweeper } from '../src/inventory/expiry.sweeper.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  createOffer,
  createPlayers,
  createTestApp,
  FakeClock,
  resetDatabase,
  signWebhook,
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

  /** Reserves and starts checkout; returns the order awaiting payment. */
  async function checkedOut(
    player: TestPlayer,
    offerId: number,
    quantity: number,
  ) {
    const held = await reserve(player, offerId, quantity);
    const { id } = held.body.reservation;
    const checkout = await request(app.getHttpServer())
      .post(`/api/reservations/${id}/checkout`)
      .set('Cookie', player.cookie);
    expect(checkout.status).toBe(200);
    return prisma.order.findUniqueOrThrow({ where: { reservationId: id } });
  }

  function paymentSucceeded(
    order: { id: string; amountCents: number },
    eventId = 'evt_1',
  ) {
    return {
      id: eventId,
      type: 'payment.succeeded',
      data: { orderId: order.id, amountCents: order.amountCents },
    };
  }

  function deliver(event: unknown) {
    const { body, signature } = signWebhook(event, clock.now());
    return request(app.getHttpServer())
      .post('/api/webhooks/payment')
      .set('Content-Type', 'application/json')
      .set('X-Mock-Signature', signature)
      .send(body);
  }

  const orderStatus = async (id: string) =>
    (await prisma.order.findUniqueOrThrow({ where: { id } })).status;

  it('creates one order when the same webhook is delivered twice', async () => {
    const offer = await createOffer(prisma, clock, { stock: 5 });
    const order = await checkedOut(alice, offer.id, 2);
    expect(order.status).toBe('pending');
    const event = paymentSucceeded(order);

    const first = await deliver(event);
    const second = await deliver(event);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(first.body).toEqual({ received: true });
    expect(second.body).toEqual({ received: true, duplicate: true });
    expect(await prisma.order.count()).toBe(1);
    expect(await orderStatus(order.id)).toBe('paid');
    expect(await holdStatus(order.reservationId)).toBe('converted');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 2 });
  });

  it('copes with both copies of the webhook arriving at the same moment', async () => {
    const offer = await createOffer(prisma, clock, { stock: 5 });
    const order = await checkedOut(alice, offer.id, 2);

    const responses = await Promise.all([
      deliver(paymentSucceeded(order)),
      deliver(paymentSucceeded(order)),
      deliver(paymentSucceeded(order, 'evt_other')),
    ]);

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await prisma.order.count()).toBe(1);
    expect(await orderStatus(order.id)).toBe('paid');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 2 });
  });

  it('refunds a success that arrives after the units were sold to someone else', async () => {
    const offer = await createOffer(prisma, clock, { stock: 2 });
    const late = await checkedOut(alice, offer.id, 2);
    clock.advance(TTL);
    await sweep();
    const next = await checkedOut(bob, offer.id, 2);

    const response = await deliver(paymentSucceeded(late));

    expect(response.status).toBe(200);
    expect(await orderStatus(late.id)).toBe('refund_required');
    expect(await orderStatus(next.id)).toBe('pending');
    expect(await holdStatus(next.reservationId)).toBe('active');
    expect(await counters(offer.id)).toEqual({ reserved: 2, sold: 0 });
  });

  it('refunds a late success even if no sweep has run yet', async () => {
    const offer = await createOffer(prisma, clock, { stock: 2 });
    const late = await checkedOut(alice, offer.id, 2);
    clock.advance(TTL);

    await deliver(paymentSucceeded(late));

    expect(await orderStatus(late.id)).toBe('refund_required');
    expect(await holdStatus(late.reservationId)).toBe('expired');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 0 });
  });

  it('settles a last-second payment racing the sweeper one way or the other', async () => {
    const inventory = app.get(InventoryService);
    const outcomes: string[] = [];

    for (let attempt = 0; attempt < 10; attempt++) {
      clock.reset();
      const offer = await createOffer(prisma, clock, { stock: 1 });
      const order = await checkedOut(alice, offer.id, 1);
      clock.advance(TTL - 1);
      const justAfter = new Date(clock.now().getTime() + 2);

      const [response] = await Promise.all([
        deliver(paymentSucceeded(order, `evt_race_${attempt}`)),
        inventory.expireDue(prisma, justAfter),
      ]);

      expect(response.status).toBe(200);
      const { reserved, sold } = await counters(offer.id);
      outcomes.push(
        [
          await holdStatus(order.reservationId),
          await orderStatus(order.id),
          reserved,
          sold,
        ].join(' '),
      );
    }

    for (const outcome of outcomes) {
      expect(['converted paid 0 1', 'expired refund_required 0 0']).toContain(
        outcome,
      );
    }
  });
});
