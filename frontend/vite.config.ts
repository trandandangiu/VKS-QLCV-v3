  import tailwindcss from '@tailwindcss/vite';
  import react from '@vitejs/plugin-react';
  import path from 'path';
  import { defineConfig } from 'vite';
  import { VitePWA } from 'vite-plugin-pwa';

  export default defineConfig(() => {
    const rawBase = process.env.VITE_BASE_PATH || '/';
    const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    const basePrefix = base === '/' ? '' : base.replace(/\/$/, '');

    return {
    base,
    plugins: [
      react(),
      tailwindcss(),

      // ══════════════════════════════════════════════
      // PWA — Cho phép cài app lên điện thoại
      // ══════════════════════════════════════════════
      VitePWA({
        registerType: 'autoUpdate',

        // Assets cần có sẵn trong bản build
        includeAssets: ['logo.svg', 'background.jpg', 'icons/*.png'],

        // ═══ MANIFEST — Thông tin app khi cài lên máy ═══
        manifest: {
          name: 'VKS-QLCV — Quản lý công văn',
          short_name: 'VKS-QLCV',
          description: 'Hệ thống quản lý công văn VKSND TP.HCM',
          theme_color: '#B71C1C',
          background_color: '#ffffff',
          display: 'standalone',
          orientation: 'portrait',
          scope: base,
          start_url: base,
          lang: 'vi',
          categories: ['productivity', 'government', 'business'],

          icons: [
            {
              src: `${basePrefix}/icons/192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePrefix}/icons/512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${basePrefix}/icons/256.png`,
              sizes: '256x256',
              type: 'image/png',
              purpose: 'any',
            },
          ],

          shortcuts: [
            {
              name: 'Xem công văn',
              short_name: 'Công văn',
              description: 'Mở danh sách công văn',
              url: `${base}?view=dispatches`,
              icons: [{ src: `${basePrefix}/icons/192.png`, sizes: '192x192' }],
            },
            {
              name: 'Đăng nhập',
              short_name: 'Đăng nhập',
              url: `${basePrefix}/login`,
              icons: [{ src: `${basePrefix}/icons/192.png`, sizes: '192x192' }],
            },
          ],
        },

        // ═══ WORKBOX — Service Worker cache ═══
        // ═══ DÙNG CUSTOM SERVICE WORKER ═══
        srcDir: 'src',
        filename: 'sw.ts',
        strategies: 'injectManifest',
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,jpg,jpeg}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },

        // Tắt PWA trong dev (tránh cache lỗi khi code)
        devOptions: {
          enabled: true,   // ⭐ BẬT để test PWA trên localhost
          type: 'module',
          navigateFallback: 'index.html',

        },
      }),
    ],

    // ═══ GIỮ NGUYÊN cấu hình cũ ═══
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },

    server: {
      port: 5173,
      host: '0.0.0.0',
      allowedHosts: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
    };
  });