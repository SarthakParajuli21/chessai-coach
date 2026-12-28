import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { offline } from './scripts/offline.ts'

export default defineConfig({
  // Relative URLs let the build run from any path, including GitHub Pages.
  base: './',
  plugins: [react(), tailwindcss(), offline()],
  // The built app contains these libraries, so their notices have to travel with it.
  build: { license: { fileName: 'licenses.md' } },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.ts'],
    testTimeout: 20_000,
    setupFiles: ['./src/test/setup.ts'],
  },
})
