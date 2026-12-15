import { expect, test } from "@playwright/test";
import { PUBLIC, parseStamps, requireSignedInUser, signInAs } from "./fixtures";

// AC 4.2 / AC 5.3 / AC 5.4: Color-as-Reward.

// Storefronts are the hero SVGs. Map pins also carry data-stamped
// (components/map/pinIcon.ts), so they are selected separately.
const STOREFRONTS = "svg[data-stamped]";
const STAMPED_STOREFRONTS = 'svg[data-stamped="true"]';
const STAMPED_PINS = '[data-pin][data-stamped="true"]';
const UNSTAMPED_CARD = "Unstamped — click to check in";

test(
  "signed out, every storefront renders locked grayscale with SIGNED OUT",
  PUBLIC,
  async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("SIGNED OUT")).toBeVisible();
    const storefronts = page.locator(STOREFRONTS);
    // supabase/seed.sql has four live cafés in the active season.
    await expect(storefronts.first()).toBeVisible();
    const count = await storefronts.count();
    for (let i = 0; i < count; i++) {
      await expect(storefronts.nth(i)).toHaveAttribute("data-stamped", "false");
    }
  }
);

test("a first check-in unlocks the storefront, pin and card (201)", async ({
  page,
}) => {
  const email = requireSignedInUser();
  await signInAs(page, email);
  await page.goto("/");

  const counter = page.getByText(/^\d+\/\d+ STAMPS$/);
  await expect(counter).toBeVisible();
  const before = parseStamps(await counter.textContent());
  const stampedStorefronts = await page.locator(STAMPED_STOREFRONTS).count();
  const stampedPins = await page.locator(STAMPED_PINS).count();
  const lockedCards = await page.getByText(UNSTAMPED_CARD).count();
  expect(
    lockedCards,
    "every café is already stamped for this test user: reset the local database (supabase db reset)"
  ).toBeGreaterThan(0);

  // Open the first unstamped café's dossier and check in.
  await page.getByText(UNSTAMPED_CARD).first().click();
  const form = page.getByRole("form", { name: /^Check in at / });
  await expect(form).toBeVisible();
  for (const criterion of [
    "Coffee quality",
    "Ambiance",
    "Workspace friendliness",
  ]) {
    await form
      .getByRole("radiogroup", { name: criterion })
      .getByText("4", { exact: true })
      .click();
  }
  await form
    .getByLabel("Tasting note")
    .fill("E2E check-in: bright, jammy pour-over by the window.");
  await form.getByRole("button", { name: "Stamp this café" }).click();

  // 201: the drawer shows the stamp, and the colour unlocks everywhere.
  await expect(page.getByTestId("stamp-unlock")).toContainText("✓ STAMPED");
  await expect(counter).toHaveText(
    `${before.stamped + 1}/${before.total} STAMPS`
  );
  await expect(page.locator(STAMPED_STOREFRONTS)).toHaveCount(
    stampedStorefronts + 1
  );
  await expect(page.locator(STAMPED_PINS)).toHaveCount(stampedPins + 1);
  await expect(page.getByText(UNSTAMPED_CARD)).toHaveCount(lockedCards - 1);
});
