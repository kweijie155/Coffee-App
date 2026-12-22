import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' makes built asset links relative, so the app works from any
// GitHub Pages sub-path without hardcoding the repo name.
export default defineConfig({
  plugins: [react()],
  base: './',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
