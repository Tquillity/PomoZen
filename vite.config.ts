/// <reference types="vitest" />
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import sitemap from 'vite-plugin-sitemap';

/**
 * Desktop (Tauri) build: `vite build --mode desktop`.
 * The desktop app is fully offline and private, so it drops everything that
 * only makes sense on the hosted website: analytics/GTM scripts, the service
 * worker (Tauri already serves the files from disk) and the sitemap.
 */
const desktopHtml = (): Plugin => ({
  name: 'pomozen-desktop-html',
  transformIndexHtml(html) {
    return html
      .replace(/[ \t]*<!-- web-only:start -->[\s\S]*?<!-- web-only:end -->\n?/g, '')
      // The Tauri dev server is plain http://localhost; don't let the CSP
      // rewrite local requests to https.
      .replace(/\s*upgrade-insecure-requests;/, '');
  },
});

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isDesktop = mode === 'desktop';

  const webOnlyPlugins = [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.png', 
        'apple-touch-icon.png', 
        'pwa-192x192.png', 
        'pwa-512x512.png'
      ],
      workbox: {
        navigateFallbackDenylist: [/^\/pomo-ads\.html/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        globIgnores: ['**/pomo-ads.html'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('pomo-ads.html'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/sounds/') && url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pomozen-sounds-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      },
      manifest: {
        name: 'PomoZen',
        short_name: 'PomoZen',
        description: 'Free Online Pomodoro Timer',
        start_url: '/',
        display: 'standalone',
        background_color: '#c15c5c',
        theme_color: '#ba4949',
        scope: '/',
        id: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    }),
    sitemap({
      hostname: 'https://pomozen.online',
      exclude: ['/pomo-ads', '/pomo-ads.html'],
      generateRobotsTxt: false,
      readable: true,
    })
  ];

  return {
    // Fixed port so `tauri dev` can find the dev server.
    server: isDesktop ? { port: 5173, strictPort: true } : undefined,
    build: isDesktop ? { outDir: 'dist-desktop' } : undefined,
    plugins: [
      react(),
      tailwindcss(),
      ...(isDesktop ? [desktopHtml()] : webOnlyPlugins),
    ],
    // Note: CSP is set via meta tag in index.html
    // frame-ancestors cannot be enforced via meta tag, so for production
    // you should configure it via your hosting provider (Render) headers
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/setupTests.ts'],
      // Prevent Vitest from picking up Playwright E2E specs.
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        '**/e2e/**',
        'e2e/**',
        '**/*.e2e.*',
        'playwright.config.*',
        '**/src-tauri/**',
      ],
    },
  };
});
