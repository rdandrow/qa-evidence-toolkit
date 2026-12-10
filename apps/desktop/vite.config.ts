import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    name: 'desktop',
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Playwright's specs (`npm run e2e`) match Vitest's default pattern too.
    exclude: [...configDefaults.exclude, 'e2e/**', 'e2e-desktop/**'],
  },
})
