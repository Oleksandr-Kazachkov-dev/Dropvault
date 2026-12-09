# Decisions

## 1. Inventory and concurrency

**Options**

- Lock the offer row (`SELECT ... FOR UPDATE`), check in code, then update. Correct,
  but it takes more round trips with the lock held, and every caller must remember
  to lock.
- Optimistic version column with retries. In a drop nearly everyone conflicts, so
  retries pile up.
- One row per unit, taken with `FOR UPDATE SKIP LOCKED`. No hot row, but much more
  bookkeeping for units that are all identical.
- A Redis counter or script. Fast, but a second source of truth to keep in step
  with the orders.
- **Chosen:** counters on the offer row and one conditional update.

**Choice.** `InventoryService.claim` runs one statement that does
`UPDATE offers SET reserved = reserved + n WHERE ... AND opens_at <= now AND
stock - sold - reserved >= n` and inserts the reservation only if that matched.
PostgreSQL locks the row and re-checks the condition against the latest committed
counters, so 1-3 units are all-or-nothing and a drop cannot be reserved early.
The constraint `offers_inventory_check` (`sold + reserved <= stock`, nothing
negative) is the backstop for any code path.

**Trade-off.** All buyers of one offer queue on one row. That is fine at this
size; a much hotter drop would need the stock split over several rows. The
counters repeat what the reservations say, so only `InventoryService` may write
them.

**Proof.** `apps/api/test/no-oversell.e2e-spec.ts`: 200 parallel players, 20 units,
exactly 20 successes. With the stock condition removed from `claim`, the test
fails and the database constraint rejects the 21st unit.

**Per-player limit.** Counting what a player already has and then claiming is a
read-then-write. For limited drops only, both happen in one transaction behind
`pg_advisory_xact_lock(playerId, offerId)`, so one player's parallel requests
queue while other players do not.

## 2. Reservation expiry

Reservation state lives in PostgreSQL (`reservations.status`, `expires_at`).

**Options**

- An in-process timer per reservation. Lost on restart and wrong with two servers.
- A Redis TTL. Expiry notifications are not guaranteed, and the state is split
  from the stock.
- A sweeper only. Units stay locked until the next run, and correctness depends on
  the timer.
- Lazy expiry only, computing availability on every read. No job, but every list
  request aggregates reservations.
- **Chosen:** a sweeper plus lazy expiry where it matters.

**Choice.** `ExpirySweeper` calls `InventoryService.expireDue` every 2 seconds.
Reserving calls it first for that offer. `InventoryService.convert` checks
`expires_at > now` itself, so a late payment is refused even before any sweep.
Reads report a lapsed hold as expired. `expireDue` only flips `active` rows, locks
them in id order and returns the units in the same statement, so units come back
exactly once however often or concurrently it runs.

**Trade-off.** The offer list can lag by about 2 seconds after a window ends: it
shows fewer free units than there are, never more. Time comes from an injected
application clock rather than the database `now()`. That lets tests control time,
but several API servers would need synchronised clocks.

**Proof.** `apps/api/test/expiry-and-duplicate-webhook.e2e-spec.ts` (fake clock, no
waiting).

## 3. Webhooks

**Idempotency options:** check the order status only; remember event ids only;
**both (chosen)**.

- The event id is the primary key of `webhook_events`, inserted in the same
  transaction as its effects. A redelivery answers `duplicate: true`. If
  processing fails, nothing is recorded and the retry starts clean.
- Every state change is conditional on the current state. `paid` and
  `refund_required` are final, so no later event, whatever its id, can move stock a
  second time. A `failed` order is not final: it can still be paid (the player
  pressed Back on the pay page and paid), and a new checkout makes it `pending`
  again.
- The mock provider retries a delivery with backoff for about ten minutes, as real
  providers do, so a payment made while the store restarts still arrives, late if
  need be (see below).
- `orders.reservation_id` is unique: one order per reservation.
- The signature is an HMAC over the raw body with a 5-minute timestamp window, and
  the amount must match the order.

**A `succeeded` webhook after expiry, possibly after resale**

- Options: take the units again if some are free; extend the hold; **never take
  stock again and mark the order `refund_required` (chosen)**.
- Why: reservations cannot be extended, and the units may already belong to
  another player. The outcome should not depend on whether someone happened to buy
  in between.
- Trade-off: "late" means when the webhook is *processed*. A player who paid at
  4:59 whose webhook lands at 5:01 is refunded even if units are still free. No
  refund is actually sent (the mock has no refund API); the state is recorded and
  shown to the player and the admin.

## Caching during a live drop

- **Would cache:** the game list; offer names, categories, prices and opening
  times (they change only when an admin creates a drop); static web files.
- **Would never cache:** available units as the basis of a decision (the database
  update decides), reservation and order status, purchases, sessions and admin
  rights, anything in webhook handling.

Nothing is cached today. The list polls every 3 seconds.

## AI workflow

**Setup.** Claude Code with the `/spec` workflow of the Pilot Shell plugin. Claude
wrote a plan, a separate review agent that had not seen the conversation checked
it, and it was approved before any code. Implementation went task by task, tests
first, one commit per task. `CLAUDE.md` records the rules that must not break:
one writer of stock, an injected clock, a fixed lock order, confirmation only by
webhook. My global Claude Code rules (test first, verify by running it, change only
what the task needs) steered the build too. The UI was checked by scripts driving a
headless browser.

**Where Claude was wrong.** Claude's plan fixed a lock order (reservations, then
offers, then orders) to prevent deadlocks, and then designed `expireDue` as a
single statement with data-modifying CTEs that broke it: one released offer stock
and another marked orders expired, neither depending on the other. PostgreSQL does
not define the order in which such CTEs run, so the sweeper could lock the order
before the offer while the webhook locked them the other way round: a deadlock in
exactly the late-payment race. The planned tests ran expiry step by step and would
not have seen it. The review agent caught it before any code was written. The fix:
`expireDue` does not touch orders at all (an expired order is derived when read).

**One that got through, caught by an audit I asked for.** Claude's test for that
race started a payment and a sweep together ten times and accepted either result,
and this file cited it as the guard, although `CLAUDE.md` says a lock test must be
seen to fail without the lock. Before submitting I asked for an audit that was not
to assume anything works because the code exists. The audit (also Claude) removed
`FOR UPDATE` from `expireDue` and all 38 tests stayed green; in 100 attempts the
sweeper won every time, so "the payment wins" had never run. The tests now hold one
side on the row while the other arrives, in both orders, and fail without the lock.

**A smaller one, caught by running it.** The "live only" checkbox did not tick:
the router applied the URL change as a React transition, so React reset the
controlled input first. Typecheck, lint and build were all green; a scripted
browser click failed. Fixed with `useTransitions={false}` in `apps/web/src/main.tsx`.
