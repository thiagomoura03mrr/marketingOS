import { defineConfig } from '@playwright/test'
const port = process.env.COMPILED ? '5287' : '5274'
const url = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  expect: { timeout: 4000 },
  workers: 1,
  reporter: 'list',
  use: {
    channel: 'chrome',
    baseURL: url,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 8000,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run start -- --isolated --port ' + port,
    url,
    // A compiled check must run the exact assets it just built, with isolated storage.
    reuseExistingServer: !process.env.COMPILED,
    timeout: 60000,
  },
})
