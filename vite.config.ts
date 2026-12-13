import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import packageInfo from './package.json' with { type: 'json' }

const base = '/forma/'

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(packageInfo.version) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'storage', test: /[\\/]node_modules[\\/](?:dexie|zod)[\\/]/ }] } },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeManifestIcons: false,
      scope: base,
      manifest: {
        id: base,
        name: 'Forma · 个人训练管理',
        short_name: 'Forma',
        description: '个人力量训练、每日挑战与有氧计划。',
        lang: 'zh-CN',
        start_url: base,
        scope: base,
        display: 'standalone',
        theme_color: '#f6f5f2',
        background_color: '#f6f5f2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,png,webp}'],
        navigateFallback: 'index.html',
        navigateFallbackAllowlist: [/^\/forma\/(?:index\.html)?$/],
      },
    }),
  ],
})


