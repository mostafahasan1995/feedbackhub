import { defineConfig } from '@playwright/test';
import { ci, env, windows } from './support/env.ts';

export default defineConfig({
  testDir: 'tests',
  forbidOnly: ci,
  // Each journey signs in through Keycloak, and axe looks at each page twice.
  timeout: 60_000,
  // A test that passes only at the second try is not green.
  retries: 0,
  // One stack and one database: journeys that change data must not run into each other.
  workers: 1,
  // "github" shows a failure on the page of the run.
  reporter: ci ? [['list'], ['github']] : 'list',
  use: {
    // The address of the running stack, for example another port for Kubernetes.
    baseURL: env('PUBLIC_URL'),
    // Edge is part of Windows, so nothing is downloaded there.
    channel: windows ? 'msedge' : undefined,
    colorScheme: 'light',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
});
