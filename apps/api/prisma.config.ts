import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Not env('DATABASE_URL'): `prisma generate` must also work with no database
    // configured (npm install, image build).
    url:
      process.env.DATABASE_URL ??
      'postgresql://dropvault:dropvault@localhost:55432/dropvault',
  },
});
