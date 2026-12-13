import { expect, test } from "@playwright/test";
import { PUBLIC, requireOptIn } from "./fixtures";

// AC 5.1 / AC 6.4 / docs/ARCHITECTURE.md §1: a request without a session to a
// protected path gets an explicit 302 (not Next's default 307) to
// /sign-in?redirect_url=<path+query>, which Clerk sends to Google.
// Real HTTP against the running app; redirects are not followed.

const PROTECTED = [
  { path: "/stamp", returnTo: "/stamp" },
  { path: "/concierge", returnTo: "/concierge" },
  { path: "/stamp?cafe=abc", returnTo: "/stamp?cafe=abc" },
  // Signed out on /admin/* is a 302 first, never a 403.
  { path: "/admin", returnTo: "/admin" },
  { path: "/admin/raffle", returnTo: "/admin/raffle" },
  // Letter case and percent-encoding are gated too, and the visitor returns
  // to the path they asked for.
  { path: "/ADMIN", returnTo: "/ADMIN" },
  { path: "/Admin/cafes", returnTo: "/Admin/cafes" },
  { path: "/%61dmin", returnTo: "/%61dmin" },
] as const;

for (const { path, returnTo } of PROTECTED) {
  test(
    `signed out ${path} → 302 to sign-in with same-origin redirect_url`,
    PUBLIC,
    async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(302);
      const location = new URL(res.headers()["location"] ?? "", "http://x");
      expect(location.origin).toBe("http://x");
      expect(location.pathname).toBe("/sign-in");
      expect(location.searchParams.get("redirect_url")).toBe(returnTo);
    }
  );
}

test(
  "public EXPLORE stays 200 without a session",
  PUBLIC,
  async ({ request }) => {
    const res = await request.get("/", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
  }
);

// Needs a real Clerk instance: the sign-in widget comes from Clerk's script,
// which placeholder keys cannot load. Opt-in like the signed-in journeys, so
// the @public job (placeholder keys) skips it with a reason instead of failing.
test("the sign-in page offers Google and returns to the requested view", async ({
  page,
}) => {
  requireOptIn();
  await page.goto("/stamp");
  await expect(page).toHaveURL(/\/sign-in\?redirect_url=%2Fstamp/);
  await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
});
