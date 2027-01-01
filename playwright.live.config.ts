import { defineConfig } from "@playwright/test";

// Runs against a real deployment: LIVE_URL=https://... npx playwright test -c playwright.live.config.ts
// It reads pages and never signs in, so it is safe on production.
const bypass = process.env.VERCEL_BYPASS;

export default defineConfig({
  testDir: "e2e-live",
  forbidOnly: true,
  retries: 1,
  timeout: 45_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.LIVE_URL,
    browserName: "chromium",
    extraHTTPHeaders: bypass ? { "x-vercel-protection-bypass": bypass } : {},
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "phone-360", use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
