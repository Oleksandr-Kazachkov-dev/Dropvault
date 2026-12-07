-- Manual rollback of the init migration (Prisma applies only migration.sql).
DROP TABLE IF EXISTS "webhook_events", "orders", "reservations", "offers", "games", "sessions", "players";
