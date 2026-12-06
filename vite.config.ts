import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the built page works from a sub-path such as /anthill-simulator/ on GitHub Pages.
  base: './',
  server: { port: 5180, strictPort: true },
  test: {
    include: ['src/**/*.test.ts'],
    // Some tests run whole days of the simulation, which takes seconds and, on a busy
    // machine, more than the five the test runner allows by default.
    testTimeout: 30_000,
  },
});
