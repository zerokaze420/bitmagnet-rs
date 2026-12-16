import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);
const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalBaseUrl ?? `http://127.0.0.1:${port}`;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const isFullstack =
  process.env.PLAYWRIGHT_FULLSTACK === "1" ||
  process.env.PLAYWRIGHT_FULLSTACK === "true";

export default defineConfig({
  testDir: "./e2e",
  testMatch: isFullstack ? "**/fullstack.spec.ts" : "**/*.spec.ts",
  ...(isFullstack ? {} : { testIgnore: "**/fullstack.spec.ts" }),
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: "bun ./e2e/mock-server.ts",
        url: `http://127.0.0.1:${port}/__e2e/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
        env: {
          E2E_PORT: String(port),
        },
      },
});
