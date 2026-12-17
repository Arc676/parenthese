import { defineConfig, devices } from '@playwright/test'

const port = 6007

export default defineConfig({
  testDir: 'tests/storybook',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002 } },
  use: { baseURL: `http://127.0.0.1:${port}`, locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'light' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 } }],
  webServer: { command: `node tests/storybook/serve.mjs storybook-static ${port}`, url: `http://127.0.0.1:${port}/index.json`, reuseExistingServer: !process.env.CI },
})
