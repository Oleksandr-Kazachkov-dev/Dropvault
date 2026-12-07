import { testDatabaseUrl } from './test-database.js';

// Runs before each test file imports the app, so config picks these up.
process.env.DATABASE_URL = testDatabaseUrl();
process.env.SWEEP_INTERVAL_MS = '0'; // tests expire holds explicitly
// A demo setting in the shell or in compose must not change test results.
process.env.RESERVATION_TTL_SECONDS = '300';
