import { expect, test } from "@playwright/test";
import {
  SIGNED_IN_SKIP_REASON,
  hasSignedInFixture,
  notWritten,
} from "./fixtures";

// AC 4.2 / AC 5.3 / AC 5.4: Color-as-Reward.

test("signed out, every storefront renders locked grayscale with SIGNED OUT", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("SIGNED OUT")).toBeVisible();
  const storefronts = page.locator("[data-stamped]");
  const count = await storefronts.count();
  // An empty active season is valid; when there are cafés, none is stamped.
  for (let i = 0; i < count; i++) {
    await expect(storefronts.nth(i)).toHaveAttribute("data-stamped", "false");
  }
});

test("a first check-in unlocks the storefront, pin and card (201)", async () => {
  // Needs a signed-in Clerk test user and a writable test database: the
  // check-in inserts a review row. Neither exists yet (no Clerk testing
  // token, no seeded Supabase branch), so this is skipped rather than mocked.
  test.skip(!hasSignedInFixture(), SIGNED_IN_SKIP_REASON);
  throw new Error(notWritten("stamp unlock"));
});
