function integer(name: string, fallback: number, min: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}, got "${raw}"`);
  }
  return value;
}

export const config = {
  port: integer('PORT', 4000, 0),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://dropvault:dropvault@localhost:55432/dropvault',
  /** How long a reservation holds its units. */
  reservationTtlSeconds: integer('RESERVATION_TTL_SECONDS', 300, 1),
  /** How often expired holds are released. 0 turns the sweeper off. */
  sweepIntervalMs: integer('SWEEP_INTERVAL_MS', 2000, 0),
  paymentProviderUrl:
    process.env.PAYMENT_PROVIDER_URL ?? 'http://localhost:4100',
  webPublicUrl: process.env.WEB_PUBLIC_URL ?? 'http://localhost:5173',
  // `||`, not `??`: an empty value must never become an empty signing key.
  webhookSecret: process.env.WEBHOOK_SECRET || 'dev-webhook-secret',
};
