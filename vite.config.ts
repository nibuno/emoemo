import { defineConfig } from 'vite'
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
})
