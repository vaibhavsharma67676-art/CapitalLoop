import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@capitalloop/shared': path.resolve(__dirname, 'shared/src/index.ts'),
    },
  },
  ssr: {
    external: ['node:sqlite', 'pg'],
  },
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.ts'],
    testTimeout: 15000,
    hookTimeout: 15000,
    clearMocks: true,
    restoreMocks: true,
    server: {
      deps: {
        // Node built-in modules used by the server must stay external.
        external: ['node:sqlite', 'pg'],
      },
    },
  },
});