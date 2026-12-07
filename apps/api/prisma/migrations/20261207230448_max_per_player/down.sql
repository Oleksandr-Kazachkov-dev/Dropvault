-- Manual rollback (Prisma applies only migration.sql). Dropping the column also
-- drops its CHECK constraint.
ALTER TABLE "offers" DROP COLUMN IF EXISTS "max_per_player";
