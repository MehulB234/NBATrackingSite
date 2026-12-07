import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'

const historicalFixtureGuard: Plugin = {
  name: 'courtside-historical-fixture-guard',
  apply: 'build',
  generateBundle(_options, bundle) {
    const historicalFixtureIncluded = Object.values(bundle).some((output) =>
      output.type === 'chunk' && Object.keys(output.modules).some((moduleId) =>
        moduleId.replaceAll('\\', '/').endsWith('/src/data/historicalBets.ts'),
      ),
    )
    if (historicalFixtureIncluded) {
      this.error('The historical wager fixture must not be part of the production module graph.')
    }
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), historicalFixtureGuard],
  build: {
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
