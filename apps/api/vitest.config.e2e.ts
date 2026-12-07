import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: './test/global-setup.ts',
    setupFiles: ['./test/setup-env.ts'],
    // One database: test files must not run at the same time.
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
