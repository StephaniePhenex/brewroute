import { expect, test, type Locator } from "@playwright/test";
import { SEED, requireSignedInUser, signInAs } from "./fixtures";

// AC 6.1 / AC 6.2: the Community review archive on /stamp (signed out it is
// the 302 in auth-redirect.spec.ts). Uses the reviews in supabase/seed.sql,
// which span an ACTIVE and an ARCHIVED season and include a retired café.

async function expectEveryRow(rows: Locator, text: string) {
  const count = await rows.count();
  for (let i = 0; i < count; i++) await expect(rows.nth(i)).toContainText(text);
}

function resultsLabel(n: number): string {
  return `${n} ${n === 1 ? "result" : "results"}`;
}

test("Season filter narrows the archive and updates N results", async ({
  page,
}) => {
  const email = requireSignedInUser();
  await signInAs(page, email);
  await page.goto("/stamp");

  const select = page.getByLabel("Season", { exact: true });
  const counter = page.getByTestId("archive-count");
  const rows = page.locator('li[data-testid^="review-"]');

  await expect(select).toHaveValue("all");
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  await expect(counter).toHaveText(resultsLabel(all));

  await select.selectOption(SEED.archivedSeason.id);
  await expect(rows.first()).toBeVisible();
  const archived = await rows.count();
  await expect(counter).toHaveText(resultsLabel(archived));
  await expectEveryRow(rows, SEED.archivedSeason.name);

  await select.selectOption(SEED.activeSeason.id);
  await expect(rows.first()).toBeVisible();
  const active = await rows.count();
  await expect(counter).toHaveText(resultsLabel(active));
  await expectEveryRow(rows, SEED.activeSeason.name);
  // AC 2.6: a retired café keeps its reviews, labelled "(retired)".
  await expect(
    rows.filter({ hasText: SEED.retiredCafeName }).first()
  ).toContainText("(retired)");

  // Only these two seasons have reviews in the seed.
  expect(archived + active).toBe(all);

  await select.selectOption("all");
  await expect(counter).toHaveText(resultsLabel(all));
});
