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

  /**
   * Resolves once `count` statements are waiting for a row lock. It lets a test
   * put two transactions on the same row in a chosen order, without sleeping.
   * It gives up after a time limit, not a number of tries, so a slow machine
   * does not turn into a failure.
   */
  async function untilBlocked(count: number) {
    const deadline = performance.now() + 10_000;
    do {
      const [{ waiting }] = await prisma.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
      if (waiting >= count) return;
    } while (performance.now() < deadline);
    throw new Error(`expected ${count} statements to wait for a lock`);
  }

  it('returns the units only once, even when two sweeps meet', async () => {
    const inventory = app.get(InventoryService);
    const offer = await createOffer(prisma, clock, { stock: 5 });
    await reserve(alice, offer.id, 2);
    await reserve(bob, offer.id, 1);
    clock.advance(TTL);
    let second!: Promise<number>;

    await prisma.$transaction(async (tx) => {
      expect(await inventory.expireDue(tx, clock.now())).toBe(3);
      second = inventory.expireDue(prisma, clock.now());
      await untilBlocked(1);
    });

    expect(await second).toBe(0);
    expect(await sweep()).toBe(0);
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 0 });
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

  const paymentFailed = (
    order: { id: string; amountCents: number },
    eventId = 'evt_failed',
  ) => ({ ...paymentSucceeded(order, eventId), type: 'payment.failed' });

  /** What the player sees for their newest purchase. */
  const purchaseStatus = async (player: TestPlayer) =>
    (
      await request(app.getHttpServer())
        .get('/api/me/purchases')
        .set('Cookie', player.cookie)
    ).body[0].status;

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

  it('keeps a paid purchase paid after its hold window has passed', async () => {
    const offer = await createOffer(prisma, clock, { stock: 2 });
    const order = await checkedOut(alice, offer.id, 1);
    await deliver(paymentSucceeded(order));

    clock.advance(TTL * 2);

    expect(await purchaseStatus(alice)).toBe('paid');
  });

  it('lets a failed payment be paid by a later success, without a new checkout', async () => {
    const offer = await createOffer(prisma, clock, { stock: 2 });
    const order = await checkedOut(alice, offer.id, 1);

    await deliver(paymentFailed(order));
    expect(await orderStatus(order.id)).toBe('failed');
    await deliver(paymentSucceeded(order, 'evt_paid'));

    expect(await orderStatus(order.id)).toBe('paid');
    expect(await holdStatus(order.reservationId)).toBe('converted');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 1 });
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
    expect(await purchaseStatus(alice)).toBe('refund_required');
    expect(await holdStatus(late.reservationId)).toBe('expired');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 0 });
  });

  // A payment in the last millisecond, and a sweeper whose clock is just past
  // the window. Whoever reaches the hold first wins; both orders are forced.
  it('confirms a payment that reaches the hold before the sweeper', async () => {
    const inventory = app.get(InventoryService);
    const offer = await createOffer(prisma, clock, { stock: 1 });
    const order = await checkedOut(alice, offer.id, 1);
    clock.advance(TTL - 1);
    const justAfter = new Date(clock.now().getTime() + 2);
    let payment!: Promise<{ status: number }>;
    let sweeping!: Promise<number>;

    await prisma.$transaction(async (tx) => {
      // Holding the order row stops the webhook after it has taken the hold,
      // so the sweeper meets a payment that is half done.
      await tx.$executeRaw`
        SELECT 1 FROM orders WHERE id = ${order.id}::uuid FOR UPDATE`;
      payment = deliver(paymentSucceeded(order)).then((response) => response);
      await untilBlocked(1);
      sweeping = inventory.expireDue(prisma, justAfter);
      await untilBlocked(2);
    });

    expect((await payment).status).toBe(200);
    expect(await sweeping).toBe(0);
    expect(await orderStatus(order.id)).toBe('paid');
    expect(await holdStatus(order.reservationId)).toBe('converted');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 1 });
  });

  it('refunds a payment that finds the sweeper already on the hold', async () => {
    const inventory = app.get(InventoryService);
    const offer = await createOffer(prisma, clock, { stock: 1 });
    const order = await checkedOut(alice, offer.id, 1);
    clock.advance(TTL - 1);
    const justAfter = new Date(clock.now().getTime() + 2);
    let payment!: Promise<{ status: number }>;

    await prisma.$transaction(async (tx) => {
      expect(await inventory.expireDue(tx, justAfter)).toBe(1);
      payment = deliver(paymentSucceeded(order)).then((response) => response);
      await untilBlocked(1);
    });

    expect((await payment).status).toBe(200);
    expect(await orderStatus(order.id)).toBe('refund_required');
    expect(await holdStatus(order.reservationId)).toBe('expired');
    expect(await counters(offer.id)).toEqual({ reserved: 0, sold: 0 });
  });
});
