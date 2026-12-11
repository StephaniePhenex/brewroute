import { expect, test } from "@playwright/test";
import {
  requireSignedInAdmin,
  requireSignedInUser,
  signInAs,
} from "./fixtures";

// AC 1.1: a signed-in USER on /admin/* gets 403 Forbidden. The signed-out
// half (302, never 403) is in auth-redirect.spec.ts. page.goto is used rather
// than a bare request so Clerk's session refresh runs in the browser.

test("signed-in USER on /admin, /admin/cafes and /admin/raffle → 403", async ({
  page,
}) => {
  const email = requireSignedInUser();
  await signInAs(page, email);
  for (const path of ["/admin", "/admin/cafes", "/admin/raffle"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(403);
  }
  // The same USER still reaches their own pages.
  const stamp = await page.goto("/stamp");
  expect(stamp?.status()).toBe(200);
});

test("signed-in ADMIN reaches the organizer desk (200)", async ({ page }) => {
  const email = requireSignedInAdmin();
  await signInAs(page, email);
  const res = await page.goto("/admin/cafes");
  expect(res?.status()).toBe(200);
  await expect(page.getByText("403 Forbidden")).toHaveCount(0);
});
