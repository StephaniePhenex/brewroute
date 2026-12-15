import { defineConfig, devices } from "@playwright/test";

// End-to-end journeys from CLAUDE.md §4 (Issue #10). See e2e/README.md.
//
// `@public` journeys need no account: CI runs them on every pull request
// against a local Supabase stack with placeholder Clerk keys. Signed-in
// journeys need a Clerk development instance with test users and are opt-in
// (E2E_SIGNED_IN=1). No secret is read or written here; values come from the
// environment the run starts with.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const externalBaseURL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./e2e/global-setup.ts",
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
