import { defineConfig, devices } from "@playwright/test";

import { webOrigin } from "./tests/fixtures/browser-servers.mjs";

const chromium = {
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  },
};
const webkitTests = [
  "**/reader-layout.spec.ts",
  "**/blog-discovery.spec.ts",
  "**/live.spec.ts",
  "**/preview.spec.ts",
  "**/studio.spec.ts",
];

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: webOrigin,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...chromium } },
    {
      name: "mobile",
      testIgnore: ["**/pdf.spec.ts"],
      use: { ...devices["Pixel 7"], ...chromium },
    },
    {
      name: "webkit-desktop",
      testMatch: webkitTests,
      use: devices["Desktop Safari"],
    },
    {
      name: "webkit-mobile",
      testMatch: webkitTests,
      use: devices["iPhone 13"],
    },
  ],
  webServer: {
    command: "node --use-env-proxy tests/fixtures/worker.mjs",
    url: `${webOrigin}/en`,
    reuseExistingServer: false,
  },
});
