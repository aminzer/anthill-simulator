import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative URLs, so the built page works from a sub-path such as /anthill-simulator/ on GitHub Pages.
  base: './',
  server: { port: 5173, strictPort: true },
  test: { include: ['src/**/*.test.ts'] },
});
