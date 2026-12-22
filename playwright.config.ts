import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL: process.env.APP_URL ?? "http://localhost:3000",
    launchOptions: process.platform === "win32" ? { channel: "chrome" } : {},
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 940 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
  ],
});
