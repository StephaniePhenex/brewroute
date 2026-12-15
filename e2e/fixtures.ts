import { test, type Page } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";

// Shared fixtures for the Issue #10 journeys. See e2e/README.md.
//
// Two tiers:
// - `@public` specs need no account. CI runs them on every pull request
//   against a local Supabase stack with placeholder (non-secret) Clerk keys.
// - Signed-in specs need a Clerk *development* instance with test users and
//   sign in through @clerk/testing's sign-in token helper. They are opt-in
//   (E2E_SIGNED_IN=1). Without the flag they skip with a reason; with it, a
//   missing variable fails the run instead of skipping it.

export const PUBLIC = { tag: "@public" } as const;

/** Rows from supabase/seed.sql that the journeys rely on. */
export const SEED = {
  activeSeason: {
    id: "22222222-2222-4222-8222-000000000002",
    name: "Autumn Crawl",
  },
  archivedSeason: {
    id: "22222222-2222-4222-8222-000000000001",
    name: "Summer Pour-Over Trail",
  },
  retiredCafeName: "Pastel Press Café",
} as const;

const NOT_OPTED_IN =
  "signed-in journeys are opt-in: set E2E_SIGNED_IN=1 with a Clerk test user (e2e/README.md)";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `E2E_SIGNED_IN=1 but ${name} is not set (see e2e/README.md)`
    );
  }
  return value;
}

/**
 * The signed-in journeys write rows (a check-in), so they only run against a
 * local, disposable Supabase stack unless E2E_ALLOW_REMOTE_DB=1 says the
 * target is disposable. With E2E_BASE_URL the server's database is unknown,
 * so the same flag is required.
 */
function assertDisposableDatabase(): void {
  if (process.env.E2E_ALLOW_REMOTE_DB === "1") return;
  if (process.env.E2E_BASE_URL) {
    throw new Error(
      "E2E_BASE_URL points at an external server; set E2E_ALLOW_REMOTE_DB=1 only if its database is disposable"
    );
  }
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  if (!LOOPBACK.has(new URL(url).hostname)) {
    throw new Error(
      "signed-in journeys write data: NEXT_PUBLIC_SUPABASE_URL must be a local Supabase stack"
    );
  }
}

/**
 * Guard for any journey that needs a real Clerk instance. Skips with a reason
 * unless E2E_SIGNED_IN=1; once opted in, a missing secret or a non-disposable
 * database fails the run instead of skipping it.
 */
export function requireOptIn(): void {
  test.skip(process.env.E2E_SIGNED_IN !== "1", NOT_OPTED_IN);
  required("CLERK_SECRET_KEY");
  assertDisposableDatabase();
}

/** Skips unless opted in, checks the setup, returns the USER account email. */
export function requireSignedInUser(): string {
  requireOptIn();
  return required("E2E_USER_EMAIL");
}

/** As requireSignedInUser, for the optional ADMIN test account. */
export function requireSignedInAdmin(): string {
  test.skip(
    process.env.E2E_SIGNED_IN === "1" && !process.env.E2E_ADMIN_EMAIL,
    "E2E_ADMIN_EMAIL is not set: no ADMIN test account is provisioned"
  );
  requireOptIn();
  return required("E2E_ADMIN_EMAIL");
}

/**
 * Signs in with Clerk's testing helper: it creates a sign-in token through
 * the backend API (ticket strategy), so no password or Google consent screen
 * is involved. Needs clerkSetup() from e2e/global-setup.ts.
 */
export async function signInAs(page: Page, emailAddress: string) {
  // Any public page that loads Clerk.
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress });
}

/** Parses the masthead counter, e.g. "2/4 STAMPS". */
export function parseStamps(text: string | null): {
  stamped: number;
  total: number;
} {
  const match = /^(\d+)\/(\d+) STAMPS$/.exec((text ?? "").trim());
  if (!match) throw new Error(`unexpected stamp counter: ${String(text)}`);
  return { stamped: Number(match[1]), total: Number(match[2]) };
}
