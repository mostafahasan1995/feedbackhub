import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Only on a developer's machine. A container gets its environment from outside.
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

export default defineConfig({
  schema: 'prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // "prisma generate" needs no database, so a missing value is not an error here.
    url: process.env.DATABASE_URL ?? '',
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
