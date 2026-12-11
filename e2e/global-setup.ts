import { clerkSetup } from "@clerk/testing/playwright";

// Fetches a Clerk testing token (bypasses bot protection for the test run)
// only when signed-in journeys are opted in. `dotenv: false` keeps
// @clerk/testing from loading .env.local or .env on its own: every value
// comes from the environment the run was started with.
export default async function globalSetup(): Promise<void> {
  if (process.env.E2E_SIGNED_IN !== "1") return;
  await clerkSetup({ dotenv: false });
}
