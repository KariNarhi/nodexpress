/** @file Playwright: browser tests against the running app. */
import { defineConfig, devices } from "@playwright/test";
import { BROWSER_DATABASE } from "./tests/support/databases.ts";

/** Port for the app under test, apart from the development port. */
const PORT = 3918;
const baseURL = `http://localhost:${PORT}`;

// Only Playwright's own Chromium and Firefox builds (no `channel`)
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [
    ["list"],
    ["html", { outputFolder: "reports/playwright", open: "never" }],
  ],
  globalTeardown: "./tests/browser/global-teardown.ts",
  // Shared by all tests; traces and screenshots are kept only for failures
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
  // Playwright starts the app, waits for `url`, and stops it afterwards
  webServer: {
    command: "node src/app.ts",
    url: `${baseURL}/users/login`,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT),
      MONGO_URI: BROWSER_DATABASE,
      SESSION_SECRET: "test-secret",
      NODE_ENV: "test",
      REGISTER_RATE_LIMIT: "1000",
    },
  },
});
