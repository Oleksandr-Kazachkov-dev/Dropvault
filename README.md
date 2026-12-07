# DropVault Lite

A small store for limited in-game offer drops: pooled stock, short
reservations, and a purchase that is confirmed only by the payment provider's
webhook.

## Run

Needs Docker with Compose. From the repository folder:

```bash
docker compose up --build
```

Then open <http://localhost:8080>. The first start applies the migrations and
seeds 3 accounts, 2 games and 40 offers; some drops open 2 and 5 minutes later.
Later starts keep the data.

| Login | Password | Role |
|-------|----------|------|
| `alice` | `alice-pass` | player |
| `bob` | `bob-pass` | player |
| `admin` | `admin-pass` | admin |

To make the drops upcoming again (this erases all reservations and purchases):

```bash
docker compose exec api node dist/seed/seed.js --reset
```

## Tests

With the stack running:

```bash
docker compose exec api npm run test:e2e
```

The tests use their own database, `dropvault_test`.
