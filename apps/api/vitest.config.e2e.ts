import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('../../.env')) process.loadEnvFile('../../.env');
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Set TEST_DATABASE_URL: these tests write to the database.');
}

export default defineConfig({
  test: {
    globals: true,
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: './test/support/prepare-database.ts',
    // All files share one database.
    fileParallelism: false,
    env: { DATABASE_URL: databaseUrl, LOG_LEVEL: 'silent' },
  },
});
