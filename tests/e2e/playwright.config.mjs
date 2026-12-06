// Browser smoke tests. Run from this folder: npm ci && npx playwright install chromium && npm test
// See "Browser smoke tests" in the README.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT) || 8828;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.mjs",
  fullyParallel: true,
  forbidOnly: CI,
  // No retries: a test that needs one is flaky and should be fixed.
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: CI ? [["list"], ["html", { open: "never" }], ["github"]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/jochi-portfolio/`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Viewport sizes are set per test (desktop by default, mobile where it matters).
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    // Serves the site under /jochi-portfolio/ with Pages-like 404s (see server.mjs).
    command: "node server.mjs",
    url: `http://127.0.0.1:${PORT}/jochi-portfolio/`,
    env: { E2E_PORT: String(PORT) },
    reuseExistingServer: !CI,
  },
});
