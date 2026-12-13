import { defineConfig } from '@playwright/test'
import base from '../../playwright.config'

// Long-form review separate from the fast checks in e2e/.
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'five-rounds.spec.ts',
  timeout: 300_000,
  outputDir: '../../test-results/five-rounds',
  reporter: 'list',
  webServer: {
    url: 'http://127.0.0.1:4173',
    timeout: 120_000,
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    cwd: process.cwd(),
    reuseExistingServer: false,
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    },
  },
})
