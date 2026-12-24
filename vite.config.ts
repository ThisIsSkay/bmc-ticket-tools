import { defineConfig, configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { prototypePages } from './scripts/vite-prototype-pages.mjs'
import { SITE_BASE } from './scripts/site-base.mjs'

export default defineConfig(({ mode }) => ({
  // prototypePages(): dev server and preview only (no effect on the build), so the app's Email and Survey frames work under `npm run dev`.
  plugins: [react(), prototypePages()],
  // GitHub Pages serves the site at /<repository name>/ (scripts/site-base.mjs).
  base: mode === 'github-pages' ? SITE_BASE : '/',
  build: {
    rollupOptions: {
      // Two pages: BMC Ticket Tools (index.html) at the site's main address, and the
      // original WhatsApp report page (legacy/whatsapp/index.html) at /legacy/whatsapp/.
      // Paths are relative to the project root.
      input: {
        app: 'index.html',
        whatsapp: 'legacy/whatsapp/index.html',
      },
    },
  },
  // testTimeout only ends a test that hangs. No test measures speed, and a busy computer needs more than the usual 5 seconds.
  test: { exclude: ['prototype/**', ...configDefaults.exclude], testTimeout: 60_000, hookTimeout: 60_000 },
}))
