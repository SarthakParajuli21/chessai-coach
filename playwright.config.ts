import { defineConfig, devices } from '@playwright/test'

// Set PLAYWRIGHT_CHROMIUM_PATH to use a browser you already have installed.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH
const use = executablePath ? { launchOptions: { executablePath } } : {}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    // Only the offline tests need the app stored. Elsewhere it would download everything each time.
    serviceWorkers: 'block',
    ...use,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  // Tests the production build. Run `npm run build` first.
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
})
