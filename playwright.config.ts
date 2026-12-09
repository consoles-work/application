// E2E интерфейса в браузере: фронт из `npm run dev`, бэкенд Tauri подменён
// (e2e/ui/fake-backend.js). Сценарии — docs/TESTING.md, раздел 6.1. Запуск — npm run test:e2e
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e/ui",
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:1420",
    locale: "ru-RU",
    trace: "retain-on-failure",
  },
  // WebKit — ближе всего к WKWebView, в котором приложение работает на macOS
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1400, height: 900 } } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1400, height: 900 } } },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
