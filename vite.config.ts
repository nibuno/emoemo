import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: process.env.SENTRY_SOURCEMAPS === 'true' ? 'hidden' : false,
    rollupOptions: {
      input: { main: 'index.html', privacy: 'privacy.html' },
    },
  },
  base: '/emoemo/',
  test: {
    // e2e/*.spec.ts は Playwright が実行するので、vitest の対象から外す。
    include: ['src/**/*.test.ts'],
  },
})
