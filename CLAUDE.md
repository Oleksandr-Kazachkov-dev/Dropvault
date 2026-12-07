# DropVault Lite

A small store for limited in-game offer drops: pooled stock, short reservations,
purchase confirmed only by a payment-provider webhook.

## Layout

- `apps/api` — NestJS (ESM, Vitest), Prisma 7 + raw SQL for inventory, PostgreSQL
- `apps/payment-mock` — fake payment provider (`node:http`)
- `apps/web` — React + TypeScript (Vite)

## Commands

- `docker compose up -d db` — Postgres on host port 55432
- `npm run dev` — api (4000), payment mock (4100), web (5173)
- `npm run test` — unit + e2e (e2e needs the `db` service)
- `npm run lint`, `npm run typecheck`, `npm run build`

Use Node 24 (`.nvmrc`). TypeScript stays on `~6.0`; Prisma packages stay on `7.10.1`.

## Invariants — do not break these

1. **Stock:** `sold + reserved <= stock` for every offer. The database enforces it
   with `offers_inventory_check`; never remove or weaken that constraint.
2. **Stock writes** happen only in `InventoryService`
   (`apps/api/src/inventory/inventory.service.ts`). No other file writes
   `offers.reserved` or `offers.sold`.
3. **Clock:** business time comes from the injected `CLOCK`. No SQL `now()` /
   `CURRENT_TIMESTAMP`, no `new Date()` / `Date.now()` in `apps/api/src`
   outside `clock/clock.ts`. Pass `now` as a query parameter.
4. **Lock order** in any transaction: `reservations` → `offers` → `orders`.
5. **Statuses** are `text` + SQL `CHECK`, not Prisma enums.
6. **Raw SQL** parameters are cast explicitly (`::int`, `::timestamptz`);
   aggregates are cast to `::int`.
7. A purchase is confirmed **only** by the signed webhook, never by the redirect.

## Working rules

- Write the failing test first; no real waiting in tests (use the fake clock).
- One commit per plan task; never squash or rewrite history.
- Before every commit, append new user prompts to `AI_LOG.md`, word for word.
