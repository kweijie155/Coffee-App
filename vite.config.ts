import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

// base './' makes built asset links relative, so the app works from any
// GitHub Pages sub-path without hardcoding the repo name.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    // Makes the app installable and keeps it working offline: the plugin writes
    // the manifest, and a service worker that saves every built file on the
    // phone. "prompt" means a new version waits until K taps Update, so the app
    // never reloads itself in the middle of a shot.
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Coffee dial-in',
        short_name: 'Dial-in',
        description: 'Espresso and filter recipes for my own gear, and a log of every shot.',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#f4f6f5',
        theme_color: '#f4f6f5',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
