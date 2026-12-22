import path from 'node:path';
import { defineConfig } from 'vitest/config';

const alias = { '@': path.resolve('src'), 'server-only': path.resolve('tests/empty.ts') };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      { resolve: { alias }, test: { name: 'integration', include: ['tests/integration/**/*.test.ts'], globalSetup: ['tests/integration/setup.ts'], fileParallelism: false, testTimeout: 30_000, hookTimeout: 30_000, env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://radar:radar_local_only@127.0.0.1:54329/opportunity_radar_test' } } },
    ],
  },
});
