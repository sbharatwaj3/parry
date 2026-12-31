import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the dist folder works from any host or sub-folder.
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, sourcemap: false },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
  },
});
