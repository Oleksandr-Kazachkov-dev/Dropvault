import { hashPassword } from '../auth/password.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { buildSeedOffers, SEED_GAMES, SEED_PLAYERS } from './seed-data.js';

/**
 * Fills an empty shop. A database that already has offers is left alone unless
 * `reset` is set, which deletes everything first.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  now: Date,
  { reset = false } = {},
): Promise<'seeded' | 'skipped'> {
  if (reset) {
    await prisma.$executeRaw`
      TRUNCATE webhook_events, orders, reservations, offers, games, sessions, players
      RESTART IDENTITY CASCADE`;
  } else if ((await prisma.offer.count()) > 0) {
    return 'skipped';
  }

  const players = await Promise.all(
    SEED_PLAYERS.map(async ({ password, ...player }) => ({
      ...player,
      passwordHash: await hashPassword(password),
    })),
  );

  await prisma.$transaction(async (tx) => {
    await tx.player.createMany({ data: players, skipDuplicates: true });
    const games = await tx.game.createManyAndReturn({
      data: SEED_GAMES.map((name) => ({ name })),
    });
    const gameIds = new Map(games.map((game) => [game.name, game.id]));
    await tx.offer.createMany({
      data: buildSeedOffers(now).map(({ game, ...offer }) => ({
        ...offer,
        gameId: gameIds.get(game)!,
      })),
    });
  });
  return 'seeded';
}
