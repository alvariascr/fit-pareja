import { defineConfig, devices } from '@playwright/test'

const connected = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY)
if (connected && process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321') {
  throw new Error('Las pruebas conectadas requieren una instancia local efímera de Supabase.')
}
export default defineConfig({
  testDir: './e2e',
  testMatch: connected ? 'connected.spec.ts' : 'demo.spec.ts',
  timeout: 60000,
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://127.0.0.1:4173/fit-pareja/',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4173/fit-pareja/',
    reuseExistingServer: false,
  },
})
