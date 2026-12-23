import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // describe / it / expect / vi available without imports (Jest style)
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup/env.ts'],
    // Starts one in-memory MongoDB for the whole run
    globalSetup: ['tests/setup/globalSetup.ts'],
    // The first run downloads a MongoDB binary, which can be slow
    hookTimeout: 60_000,
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/scripts/**'],
      // `npm run test:coverage` (and so CI) fails below these percentages
      thresholds: { statements: 90, lines: 90, functions: 90, branches: 80 },
    },
  },
});
