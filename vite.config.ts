import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
// Load this now: Cloudflare's plugin adds module hooks during the build, and a
// first import after that fails (seen on Node 24.4), leaving no service worker.
import 'workbox-build';

export default defineConfig({
  plugins: [
    preact(),
    // Tests need no Worker.
    !process.env.VITEST && cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        // Other melodies are fetched, and kept, when someone first opens them.
        globIgnores: ['music/more/**'],
        runtimeCaching: [{
          urlPattern: /\/music\/more\//,
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'melodies', cacheableResponse: { statuses: [200] } },
        }],
      },
      manifest: {
        name: 'Melkite Companion',
        short_name: 'Melkite',
        description: "Today's feast, readings and fast for Melkite Greek Catholics.",
        display: 'standalone',
        start_url: '/',
        theme_color: '#1C2E5A',
        background_color: '#FBF7EC',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
