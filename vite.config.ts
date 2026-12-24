/// <reference types="vitest" />
import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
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
      // The web CSP meta tag would apply on top of the CSP Tauri injects from
      // tauri.conf.json, and it lacks ipc:, so IPC falls back to the slower
      // postMessage path with console errors. tauri.conf.json's CSP is the
      // stricter, desktop-specific one: keep only that.
      .replace(/[ \t]*<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?>\n?/i, '')
      // Search-engine / social-sharing metadata is meaningless in a desktop
      // window: drop description, robots, Open Graph, Twitter cards,
      // canonical link, apple-touch-icon and the JSON-LD block.
      .replace(/[ \t]*<meta\s+name="(?:description|robots|twitter:[^"]*)"[^>]*>\n?/g, '')
      .replace(/[ \t]*<meta\s+property="og:[^"]*"[^>]*>\n?/g, '')
      .replace(/[ \t]*<link\s+rel="(?:canonical|apple-touch-icon)"[^>]*>\n?/g, '')
      .replace(/[ \t]*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, '')
      .replace(/<title>[\s\S]*?<\/title>/, '<title>PomoZen</title>');
  },
});

/**
 * Files in public/ that only serve the hosted website (ads, crawlers, social
 * previews). Vite copies public/ verbatim, so remove them from the desktop
 * output after the bundle is written.
 */
const WEB_ONLY_PUBLIC_FILES = [
  'pomo-ads.html',
  'ads.txt',
  'robots.txt',
  'sitemap.xml',
  'PomoZen.png',
  'apple-touch-icon.png',
  'pwa-maskable-512x512.png',
];

const desktopPruneWebOnlyFiles = (): Plugin => {
  let outDir = '';
  return {
    name: 'pomozen-desktop-prune-web-only-files',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await Promise.all(
        WEB_ONLY_PUBLIC_FILES.map((file) => rm(path.join(outDir, file), { force: true }))
      );
    },
  };
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isDesktop = mode === 'desktop';

  const webOnlyPlugins = [
    VitePWA({
      registerType: 'autoUpdate',
      // A plain <script> in <head> blocks rendering; defer the SW registration.
      injectRegister: 'script-defer',
      includeAssets: [
        'favicon.png', 
        'apple-touch-icon.png', 
        'pwa-192x192.png', 
        'pwa-512x512.png',
        'pwa-maskable-512x512.png'
      ],
      workbox: {
        navigateFallbackDenylist: [/^\/pomo-ads\.html/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // PomoZen.png is only the social-preview image; don't precache it.
        globIgnores: ['**/pomo-ads.html', '**/PomoZen.png'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('pomo-ads.html'),
            handler: 'NetworkOnly',
          },
          {
            // Ambient loops in /sounds/ and hashed breathing voice clips in /assets/.
            urlPattern: ({ url }) =>
              (url.pathname.startsWith('/sounds/') || url.pathname.startsWith('/assets/')) &&
              url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'pomozen-sounds-v2',
              // <audio> asks for byte ranges; serve them from the cached full file.
              rangeRequests: true,
              expiration: {
                maxEntries: 400,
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
        background_color: '#a84b4b',
        theme_color: '#a84b4b',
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
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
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

  const { version } = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

  return {
    define: { __APP_VERSION__: JSON.stringify(version) },
    // Fixed port so `tauri dev` can find the dev server.
    server: isDesktop ? { port: 5173, strictPort: true } : undefined,
    build: isDesktop ? { outDir: 'dist-desktop' } : undefined,
    plugins: [
      react(),
      tailwindcss(),
      ...(isDesktop ? [desktopHtml(), desktopPruneWebOnlyFiles()] : webOnlyPlugins),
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
