import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, searchForWorkspaceRoot, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import brand from '../brand.config.json'

/**
 * Content-Security-Policy for production builds (defence in depth, the app has no known XSS sink).
 * Added as a meta tag at build time only: the dev server needs inline scripts for hot reload.
 * antd injects its styles at runtime, hence style-src 'unsafe-inline'. connect-src and img-src allow the API server.
 */
function cspPlugin(): Plugin {
  return {
    name: 'app-csp',
    apply: 'build',
    transformIndexHtml() {
      const env = loadEnv('production', process.cwd(), 'VITE_');
      let apiOrigin = '';
      try { apiOrigin = new URL(env.VITE_SERVER_URL || 'http://localhost:3001').origin; } catch { /* keep self only */ }
      const policy = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        // The profile picture is served by the API server (another origin than the app).
        `img-src 'self' data: blob: ${apiOrigin}`.trim(),
        "font-src 'self' data:",
        `connect-src 'self' ${apiOrigin}`.trim(),
        "worker-src 'self' blob:",
        // My Documents previews a decrypted PDF from an in-memory blob: URL in a frame (nothing else is framed).
        "frame-src 'self' blob:",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
    },
  };
}

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 30000,
    typecheck: {
      tsconfig: './tsconfig.vitest.json',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/utils/**', 'src/context/**', 'src/components/**'],
      exclude: [
        'src/test/**',
        'src/main.tsx',
        'src/config.ts',
        'src/App.tsx',
        // Native Capacitor services — cannot be unit tested in jsdom
        '**/services/SQLiteService.ts',
        '**/services/NotificationService.ts',
        '**/services/DataService.ts',
        // Thin service wrappers — integration/E2E tested
        '**/services/FileStorageService.ts',
        '**/services/WebApiService.ts',
        // PDF export utility — outputs binary, impractical to unit test
        'src/utils/pdfExport.ts',
        // Static/Legal pages — no business logic
        'src/components/Legal/**',
        // Profile mega-component — 2200+ lines, covered by E2E tests
        'src/components/Profile/**',
        // Auth screens — covered by E2E tests
        'src/components/Auth/PinInput.tsx',
        'src/components/Auth/ForgotPinScreen.tsx',
        'src/components/Auth/RegionSetupScreen.tsx',
        // Layout and Dashboard — complex UI, covered by E2E tests
        'src/components/Layout/AppLayout.tsx',
        'src/components/Dashboard/**',
        // Large complex components primarily covered by E2E tests
        'src/components/Expenses/ExpensesPage.tsx',
        'src/components/Loans/LoansPage.tsx',
        'src/components/SavingsGoals/SavingsGoalsPage.tsx',
        // Auth context — covered by auth E2E tests
        'src/context/AuthContext.tsx',
      ],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
  plugins: [
    cspPlugin(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: brand.appName,
        short_name: brand.shortName,
        description: brand.tagline,
        theme_color: '#0b1220',
        background_color: '#0b1220',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // 4 MiB
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // API responses carry the user's whole data set (credentials included): never store them in Cache Storage.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /\/api\//i,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: false, // fall back to next port if 5173 is truly taken
    // Only the workspace and the one brand file at the repo root, never the whole parent folder.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), fileURLToPath(new URL('../brand.config.json', import.meta.url))] },
  },
  optimizeDeps: {
    include: [
      'antd',
      '@ant-design/icons',
      'recharts',
      'react-router-dom',
      'axios',
    ],
  },
})
