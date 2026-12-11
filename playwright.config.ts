import { defineConfig, devices } from "@playwright/test";

// End-to-end journeys from CLAUDE.md §4 (Issue #10).
//
// The app needs real Clerk keys at runtime (clerkMiddleware throws without
// them), so these specs run against a server started with the developer's own
// git-ignored .env.local, or against E2E_BASE_URL. CI runs them only when the
// repository opts in (see .github/workflows/ci.yml). No secret is read or
// written here.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const externalBaseURL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: externalBaseURL ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Serve a production build. Build first with `npm run build`.
  webServer: externalBaseURL
    ? undefined
    : {
        command: `npm run start -- --port ${PORT}`,
        url: `http://localhost:${PORT}/sign-in`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
