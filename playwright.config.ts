import { defineConfig, devices } from "@playwright/test";
import { webOrigin } from "./tests/fixtures/browser-servers.mjs";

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
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      testIgnore: ["**/pdf.spec.ts"],
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: "node --use-env-proxy tests/fixtures/worker.mjs",
    url: `${webOrigin}/en`,
    reuseExistingServer: false,
  },
});
