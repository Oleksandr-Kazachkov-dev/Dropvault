/**
 * The e2e suite drops and recreates its database, so it only ever accepts a
 * database whose name ends with `_test`.
 */
export function testDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL;
  const url = new URL(
    explicit ??
      process.env.DATABASE_URL ??
      'postgresql://dropvault:dropvault@localhost:55432/dropvault',
  );
  if (!explicit) url.pathname = '/dropvault_test';

  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(
      `Refusing to run tests against "${name}": the database name must end with _test`,
    );
  }
  return url.toString();
}
