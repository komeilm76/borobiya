import { defineConfig } from "@playwright/test";

/** Deterministic local UI integration only. The dedicated real-backend suite remains unchanged. */
export default defineConfig({
  testDir: "./e2e-local/map-v2", testMatch: "**/*.pw.ts", workers: 1, retries: 0, timeout: 45_000, expect: { timeout: 15_000 },
  reporter: "line", outputDir: "./node_modules/.map-v2-results",
  use: {
    baseURL: "http://127.0.0.1:5173", viewport: { width: 1280, height: 800 },
    launchOptions: { executablePath: process.env.MAP_V2_CHROMIUM_PATH, args: process.env.MAP_V2_CHROMIUM_PATH ?
      ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] },
    serviceWorkers: "block", screenshot: "off", trace: "off", video: "off"
  },
  webServer: { command: "npm run dev -- --port 5173 --strictPort", url: "http://127.0.0.1:5173", reuseExistingServer: !process.env.CI }
});
