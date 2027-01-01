import { defineConfig } from "@playwright/test";

const PORT = 3200;
const BACKEND = 8097;

export default defineConfig({
  testDir: "e2e",
  workers: 1, // the fixture backend keeps state
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: "chromium",
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "phone-360", use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true } },
    { name: "tablet-820", use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    { command: "node e2e/fixture-backend.mjs", url: `http://127.0.0.1:${BACKEND}/__calls`, env: { FIXTURE_PORT: String(BACKEND) }, reuseExistingServer: !process.env.CI },
    {
      command: `npx next start -H 127.0.0.1 -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/login`,
      env: { MBOKA_API_BASE_URL: `http://127.0.0.1:${BACKEND}`, TURNSTILE_SECRET_KEY: "" },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
