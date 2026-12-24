import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.spec.ts'],
    // main.ts gets it from NestFactory. A unit test imports less than that.
    setupFiles: ['reflect-metadata'],
  },
});
