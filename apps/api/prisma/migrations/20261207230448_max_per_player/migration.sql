-- Optional cap on the units one player can hold or own. NULL means no limit.
ALTER TABLE "offers" ADD COLUMN "max_per_player" INTEGER;

ALTER TABLE "offers" ADD CONSTRAINT "offers_max_per_player_check"
    CHECK ("max_per_player" IS NULL OR "max_per_player" > 0);
