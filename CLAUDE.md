# DropVault Lite

A small store for limited in-game offer drops: pooled stock, short reservations,
purchase confirmed only by a payment-provider webhook.

## Project goals and scope

- Treat the official candidate brief as the source of product requirements.
- Prioritize inventory correctness, payment integrity, security and reproducibility.
- Keep the implementation simple enough to explain and modify in a live interview.
- Prefer the existing architecture and conventions over new abstractions or dependencies.
- Distinguish mandatory requirements from optional improvements. Do not silently expand scope.
- If the brief conflicts with the implementation or a documented decision, surface the conflict
  before changing behavior. Do not search for private hiring criteria or previous submissions.

## Layout

- `apps/api` — NestJS (ESM, Vitest), Prisma 7 + raw SQL for inventory, PostgreSQL.
- `apps/payment-mock` — fake payment provider (`node:http`).
- `apps/web` — React + TypeScript (Vite).
- `README.md` — setup, demo credentials, tests and omitted functionality.
- `DECISIONS.md` — architecture, alternatives, trade-offs and authentic AI workflow evidence.
- `AI_LOG.md` — actual main user prompts in chronological order.

## Commands

- `docker compose up --build` — the whole system, web on 8080.
- `docker compose up -d db` — only Postgres, on host port 55432.
- `npm run db:migrate -w apps/api` — apply database migrations.
- `npm run seed -w apps/api -- --reset` — reset and seed disposable development data only.
- `npm run dev` — API (4000), payment mock (4100), web (5173).
- `npm run test` — unit + e2e (e2e needs the `db` service).
- `npm run lint`, `npm run typecheck`, `npm run build`.

Use Node 24 (`.nvmrc`). TypeScript stays on `~6.0`; Prisma packages stay on `7.10.1`.
Do not upgrade dependencies, change the lockfile unnecessarily or reset a non-disposable database.

## Invariants — do not break these

1. **Stock:** `sold + reserved <= stock` for every offer. The database enforces it
   with `offers_inventory_check`; never remove or weaken that constraint. Stock counters
   must remain non-negative; available stock is `stock - sold - reserved`.
2. **Stock writes** happen only in `InventoryService`
   (`apps/api/src/inventory/inventory.service.ts`). No other file writes
   `offers.reserved` or `offers.sold`.
3. **Clock:** business time comes from the injected `CLOCK`. No SQL `now()` /
   `CURRENT_TIMESTAMP`, no `new Date()` / `Date.now()` in `apps/api/src`
   outside `clock/clock.ts`. Pass `now` as a query parameter.
4. **Lock order** in any transaction: `reservations` → `offers` → `orders`.
   A claim on a drop with a per-player limit takes its advisory lock before them.
   Do not write two of these tables from independent CTEs: their order is undefined.
   If touching multiple rows of one table, use a consistent ordering where applicable.
5. **Statuses** are `text` + SQL `CHECK`, not Prisma enums.
6. **Raw SQL** parameters are cast explicitly (`::int`, `::timestamptz`);
   aggregates are cast to `::int`. Use parameterized queries, never interpolate untrusted input.
7. A purchase is confirmed **only** by the signed webhook, never by the redirect.
8. **Atomicity:** reservation state, inventory changes and order creation must remain
   consistent. Related database writes belong to the same transaction.
9. **Idempotency:** duplicate or concurrent webhook deliveries and repeated expiration
   processing must not create duplicate orders or apply the same stock change twice.

## Reservation and inventory

- Enforce opening time, quantity (1–3), available stock and applicable per-player limits
  on the backend, including direct API calls.
- Keep the reservation TTL configurable, defaulting to five minutes. Do not extend or renew holds.
- Multi-unit claims are all-or-nothing. Preserve conditional UPDATE and affected-row checks;
  never replace them with an unprotected read-then-write sequence.
- Release expired holds exactly once. Use the existing state-transition and locking rules.
- Correctness must not depend on frontend state, a single API instance or in-memory locks.
- When changing a transaction, reason about rollback, concurrent execution and boundary times.
- Keep transaction scope small; do not make payment-provider network calls while holding DB
  locks unless an explicitly reviewed design requires it.

## Payments and webhooks

- Preserve the existing signature-verification scheme; reject invalid signatures before mutation.
- Treat redirects and client-provided payment status as untrusted. They may inform the UI,
  but must never confirm a purchase.
- Validate webhook payloads and their association with the intended reservation/payment.
  Verify amount and currency where supported by the existing provider contract.
- Preserve the documented reservation/payment state machine. Do not invent new status values
  or allow unsupported transitions. Failed payments must not create confirmed orders.
- Duplicate events, concurrent duplicates and multiple success events for the same reservation
  must not create multiple confirmed orders. Do not rely solely on in-memory deduplication.
- Late successful payments after expiration follow the documented refund policy: never re-take
  stock that has been released or reassigned. Do not claim a real refund occurred unless the
  mock provider actually implements the corresponding behavior.
- Review expiration versus webhook races, delayed events and out-of-order delivery whenever
  changing payment or reservation logic.

## Backend and security

- Follow existing NestJS module boundaries, dependency injection and service conventions.
- Keep controllers thin; business rules belong in the appropriate services.
- Validate and normalize external inputs. Preserve meaningful HTTP errors and typed contracts.
- Derive the authenticated player identity from the trusted authentication context, not a
  client-supplied user ID. Enforce ownership checks for reservations, checkout and purchases.
- Preserve existing authentication and authorization boundaries, including admin access rules.
- Keep secrets out of source control, logs, public documentation and frontend bundles.
- Do not expose credentials, tokens, webhook secrets or unnecessary internal error details.
- Preserve schema constraints and migration history. Make schema changes through migrations;
  do not bypass constraints to make a test pass.
- Prefer explicit types and straightforward code. Avoid unjustified `any`, unsafe casts,
  blanket error suppression and speculative abstractions.

## Frontend

- Follow existing React/TypeScript conventions and component boundaries.
- Treat the API as the authority for stock, reservation expiry and purchase status.
- Do not confirm purchases optimistically. Refresh authoritative state after relevant mutations.
- Handle loading, empty, error, sold-out and expired states explicitly; prevent accidental
  duplicate submissions while requests are pending.
- Keep countdowns consistent with backend deadlines. Clean up timers and subscriptions.
- Preserve filter behavior, responsive layout, keyboard access and readable error feedback.
- Check UI changes in a real browser; typecheck and build do not prove behavior.

## Testing and verification

- Write the failing test first for bug fixes and behavior changes; use the injected fake clock,
  never real waiting for reservation expiration.
- A test that guards a lock or condition must be seen to fail without it. Use a disposable
  environment for such negative verification and restore the correct implementation afterward.
- Keep mandatory e2e tests meaningful: exercise the actual API/service and PostgreSQL behavior,
  not mocks that hide concurrency errors.
- No-oversell scenario: 200 distinct players concurrently request one unit from an offer with
  20 units. Verify exactly 20 successes, 180 stock-related rejections and consistent DB state.
- Expiration and duplicate-webhook scenario: use controlled time, verify released stock and
  exactly one order after duplicate delivery in the appropriate valid-payment scenario.
- For changes affecting these paths, cover multi-unit atomicity, opening/expiry boundaries,
  duplicate webhooks, late payments and expiration/payment races as relevant.
- Add authorization regression coverage when changing ownership or authentication logic.
- Run focused tests during implementation, then the relevant full suite, lint, typecheck
  and build before declaring the work ready. Repeat concurrency tests when appropriate.
- Do not weaken assertions, skip failing tests or change requirements to obtain a green build.
- Report actual commands, results and any checks that could not be executed. Never invent evidence.

## AI-assisted development workflow

1. **Understand:** inspect the brief, relevant code, tests and documented decisions before editing.
2. **Plan:** for non-trivial work, propose a small implementation plan, affected invariants,
   trade-offs, expected failure modes and verification strategy.
3. **Confirm:** request human approval for material changes to architecture, inventory/payment
   semantics, security boundaries, schema design, dependencies or product scope.
4. **Implement:** make the smallest coherent change; preserve unrelated user changes.
5. **Verify:** execute relevant tests, inspect the diff and check applicable invariants.
6. **Review:** challenge assumptions; look for race conditions, authorization gaps, regressions
   and unnecessary complexity. For a final audit, verify independently of earlier claims.
7. **Report:** summarize changes, decisions, actual verification results and remaining risks.

Routine changes within an approved plan do not need repeated approval. If evidence contradicts
an assumption, stop relying on it, explain the finding and propose the smallest valid correction.
Read-only audits must remain read-only until fixes are explicitly authorized.

## Documentation and Git

- One commit per completed plan task; never squash, backdate or rewrite history.
- Inspect `git status` and the diff before committing. Do not revert unrelated user changes.
- Before every commit, append new user prompts to `AI_LOG.md`, word for word, in chronological
  order. Do not reconstruct missing prompts or alter historical entries. Flag accidental secret
  exposure before committing the log; never publish credentials.
- Keep `DECISIONS.md` consistent with actual implementation: record alternatives, chosen
  approaches, reasons and accepted trade-offs for material decisions.
- Document genuine AI mistakes and how they were identified, corrected and verified.
  Distinguish human review from automated review; never fabricate human contributions.
- Update `README.md` when startup, configuration, demo credentials, tests or omissions change.
- Do not commit generated artifacts, dependency directories or secrets. Do not push or change
  repository visibility without authorization.

## Definition of done

A task is done only when its acceptance criteria are satisfied, applicable invariants are preserved,
relevant verification has been executed and the implementation is documented where needed.

Before submission, verify the official requirements, startup from a clean clone in an isolated
 environment, mandatory automated tests, browser flows, documentation and Git history.
Separate blockers from optional improvements. State any remaining limitations explicitly;
never report `READY` merely because implementation or code generation has finished.
