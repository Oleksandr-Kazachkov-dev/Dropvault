# DropVault Lite

A small store for limited in-game offer drops. A drop has a fixed number of units
and opens at a set time. Players hold 1-3 units for a few minutes, and a purchase
is confirmed only by the payment provider's webhook.

React + TypeScript, NestJS, PostgreSQL, and a mock payment provider.
Design choices are in [DECISIONS.md](DECISIONS.md).

| Dark theme | Light theme |
|---|---|
| ![The drops page in the dark theme](docs/screenshots/catalog-dark.png) | ![The drops page in the light theme](docs/screenshots/catalog-light.png) |

## What you can do

- **Browse the drops.** Search by name; filter by game, category and opening date;
  show only live drops. Upcoming drops count down to their opening time, and a drop
  cannot be reserved before it opens.
- **Reserve 1-3 units** for 5 minutes (configurable) while a countdown runs. A
  reservation cannot be extended; when it ends, the units go back to stock.
- **Pay at a mock provider** (succeed or fail). The purchase is confirmed only by the
  provider's signed webhook, never by the redirect back to the shop.
- **My purchases:** offer, quantity, time and status, with a QR receipt for paid
  orders. A player sees only their own.
- **Admin page:** create a drop and see the latest orders (see below).
- **Light and dark theme.** The theme follows the operating system until you pick one
  with the button in the header; the choice is remembered in the browser.

| Reservation with a countdown | QR receipt | Admin page |
|---|---|---|
| ![A reservation with a five minute countdown](docs/screenshots/reservation.png) | ![My purchases with a QR receipt](docs/screenshots/receipt.png) | ![The admin page with the new drop form and the orders](docs/screenshots/admin.png) |

## Run

Needs Docker with Compose, and free ports 8080, 4000, 4100 and 55432.

```bash
git clone https://github.com/Oleksandr-Kazachkov-dev/Dropvault.git dropvault
cd dropvault
docker compose up --build
```

Open <http://localhost:8080>. The first start creates the database and seeds 40
offers in 2 games; some drops open 2 and 5 minutes later. Later starts keep the
data.

## Test logins

| Login | Password | Role |
|-------|----------|------|
| `alice` | `alice-pass` | player |
| `bob` | `bob-pass` | player |
| `admin` | `admin-pass` | admin (only for the admin page) |

There is no sign-up: the brief asks for seeded players only, so these accounts are
the only ones.

**Admin page.** Log in as `admin`; an **Admin** link appears in the top bar
(<http://localhost:8080/admin>). Create a drop with a game, name, category, price,
stock, opening time and an optional limit per player, and see the latest 200 orders
with their player and status. The server refuses everyone else: players get 403 and
visitors 401.

## Tests

With the stack running, in a second terminal:

```bash
docker compose exec api npm run test:e2e
```

They use their own database, `dropvault_test`. The two required proofs:

- `apps/api/test/no-oversell.e2e-spec.ts`: 200 parallel players, 20 units
- `apps/api/test/expiry-and-duplicate-webhook.e2e-spec.ts`: fake clock, no waiting

## Trying things

- **Shorter hold:** `RESERVATION_TTL_SECONDS=30 docker compose up -d`
  (default 300).
- **Fresh demo** (erases reservations and purchases, drops become upcoming again):
  `docker compose exec api node dist/seed/seed.js --reset`
- **Duplicate webhook:** tick "Deliver the webhook twice" on the payment page.
- **Webhook by hand:** reserve, press Pay, and leave the payment page open. Then:

  ```bash
  docker compose exec db psql -U dropvault -d dropvault \
    -c "select id, amount_cents, status from orders order by created_at desc limit 3"
  scripts/send-webhook.sh <orderId> <amountCents>
  ```

  It sends one signed event twice; the second answer says `"duplicate":true`.
  The header is `x-mock-signature: t=<unix seconds>,v1=<hex>`, where `v1` is
  HMAC-SHA256 of `<t>.<raw body>` with `WEBHOOK_SECRET`
  (default `dev-webhook-secret`).

## API

| Request | Notes |
|---------|-------|
| `POST /api/auth/login` | JSON `{username, password}` only, sets a session cookie |
| `POST /api/auth/logout`, `GET /api/auth/me` | |
| `GET /api/offers` | `q`, `gameId`, `category`, `opensFrom`, `opensTo` (a date alone, `2026-06-01`, is that whole UTC day), `liveOnly` |
| `GET /api/games` | |
| `POST /api/offers/:id/reservations` | `{quantity: 1..3}`; 409 `NOT_OPEN`, `SOLD_OUT`, `LIMIT_EXCEEDED` |
| `GET /api/reservations/:id` | own reservations only |
| `POST /api/reservations/:id/checkout` | returns `{payUrl}` |
| `POST /api/webhooks/payment` | signed; the only way a purchase is confirmed |
| `GET /api/me/purchases` | own purchases only |
| `GET /api/admin/orders`, `POST /api/admin/offers` | admin only |

## Local development

Node 24 (`.nvmrc`) and Docker for the database:

```bash
docker compose up -d db && npm install
npm run db:migrate -w apps/api && npm run seed -w apps/api
npm run dev     # web on http://localhost:5173, API on 4000, payments on 4100
```

`npm test` runs unit and end-to-end tests; `npm run lint`, `npm run typecheck` and
`npm run build` cover the rest.

All settings are listed in `.env.example`. Only Docker Compose reads a `.env` file;
for `npm run dev` set variables in the shell.

```
apps/api            NestJS, Prisma, raw SQL for inventory
apps/payment-mock   fake payment provider with signed webhooks
apps/web            React (Vite)
```

## Optional items included

QR code on paid receipts, live stock by polling (3 s), per-player limit, webhook
signature check, admin page (create a drop, list orders), and notes on caching.

## What I cut

- **Registration.** None, as the brief says; the three seeded accounts are the only
  logins, and there is no password reset.
- **Refunds.** A late payment is recorded as `refund_required` and shown, but
  nothing calls the provider.
- **A durable payment mock.** It keeps sessions and unsent webhooks in memory. After
  a restart a hold that was already checked out cannot be paid, and a webhook it
  was still retrying (it tries for about ten minutes) is lost.
- **UI tests.** The repository has API and unit tests only.
- **Admin** can create drops and see the latest 200 orders; no edit or delete.
- **Pagination.** The catalogue is about 40 offers and loads in one request.
- **Production hardening.** No rate limiting; plain HTTP, so the session cookie
  has no `Secure` flag; demo secrets. Ports are bound to localhost only.
- **Out of scope in the brief:** numbered stock, gifting, full back office, design
  system, scale write-up, real payments and email, cloud deployment, mobile apps,
  multiple languages.
# Dropvault
