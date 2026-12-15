import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      thresholds: {
        statements: 70,
        branches: 60,
        functions: 70,
        lines: 74,
      },
    },
  },
});
