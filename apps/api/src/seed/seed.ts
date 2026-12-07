// CLI: `npm run seed` fills an empty database, `npm run seed -- --reset` starts over.
import { PrismaPg } from '@prisma/adapter-pg';
import { SystemClock } from '../clock/clock.js';
import { config } from '../config.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { seedDatabase } from './seed-database.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.databaseUrl }),
});

try {
  const result = await seedDatabase(prisma, new SystemClock().now(), {
    reset: process.argv.includes('--reset'),
  });
  console.log(
    result === 'seeded'
      ? 'Seeded 3 players, 2 games and 40 offers.'
      : 'Seed skipped: offers already exist (use --reset to start over).',
  );
} finally {
  await prisma.$disconnect();
}
