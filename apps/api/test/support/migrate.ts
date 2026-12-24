import { execFileSync } from 'node:child_process';

// Runs once before all e2e tests, with the same command as a deployment.
export default function migrate() {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
