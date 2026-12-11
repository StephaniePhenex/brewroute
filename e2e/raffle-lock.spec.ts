import { test } from "@playwright/test";

// AC 3.6: running a finalized raffle a second time returns 409 with a banner
// and leaves the published winners unchanged. The raffle dashboard
// (app/admin/raffle, Issue #12) is not on main yet, and the journey also needs
// an ADMIN test session and a disposable database to draw in. The database
// lock itself (PT409) is covered by supabase/tests/database.
test("second Run transparent raffle → 409 banner, winners unchanged", async () => {
  test.skip(
    true,
    "raffle dashboard UI is Issue #12 (not merged); also needs an ADMIN test session"
  );
});
