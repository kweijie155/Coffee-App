import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

// The program that runs the text recognition (ONNX Runtime). It comes from npm and
// is 14.8 MB, so it is packed to 3.8 MB and put next to the files in public/reader.
const RUNTIME = `runtime-${pkg.dependencies['onnxruntime-web']}.wasm.gz`;
function readerRuntime(): Plugin {
  const pack = () => gzipSync(readFileSync(new URL('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url)), { level: 9 });
  let packed: Buffer | undefined;
  return {
    name: 'reader-runtime',
    configureServer(server) {
      server.middlewares.use(`/reader/${RUNTIME}`, (_, res) => {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.end((packed ??= pack()));
      });
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        // Vite also adds the unpacked one, which nothing asks for.
        for (const name of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name];
        this.emitFile({ type: 'asset', fileName: `reader/${RUNTIME}`, source: pack() });
      },
    },
  };
}

// base './' makes built asset links relative, so the app works from any
// GitHub Pages sub-path without hardcoding the repo name.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __READER_RUNTIME__: JSON.stringify(RUNTIME) },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  plugins: [
    react(),
    readerRuntime(),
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
    include: ['src/**/*.test.ts', 'helper/src/**/*.test.ts'],
  },
});
