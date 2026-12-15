// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Unit tests for the opt-in guard in e2e/fixtures.ts. Playwright's `test.skip`
// is replaced with a spy, so these run in Vitest without a browser or server.
const skip = vi.fn();
vi.mock("@playwright/test", () => ({ test: { skip } }));
vi.mock("@clerk/testing/playwright", () => ({ clerk: { signIn: vi.fn() } }));

const { requireOptIn } = await import("./fixtures");

const KEYS = [
  "E2E_SIGNED_IN",
  "CLERK_SECRET_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "E2E_BASE_URL",
  "E2E_ALLOW_REMOTE_DB",
] as const;

describe("requireOptIn", () => {
  beforeEach(() => {
    skip.mockClear();
    for (const key of KEYS) vi.stubEnv(key, "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("skips with the opt-in reason when E2E_SIGNED_IN is not 1", () => {
    // The placeholder-key CI job: E2E_SIGNED_IN unset. The skip spy does not
    // throw, so the later checks still run; give them valid values.
    vi.stubEnv("CLERK_SECRET_KEY", "sk_live_e2e_placeholder_not_a_secret");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    requireOptIn();
    expect(skip).toHaveBeenCalledWith(
      true,
      expect.stringMatching(/opt-in: set E2E_SIGNED_IN=1/)
    );
  });

  it("does not skip when opted in against a local stack", () => {
    vi.stubEnv("E2E_SIGNED_IN", "1");
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_value");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
    requireOptIn();
    expect(skip).toHaveBeenCalledWith(false, expect.any(String));
  });

  it("fails instead of skipping when opted in without a Clerk secret", () => {
    vi.stubEnv("E2E_SIGNED_IN", "1");
    expect(() => requireOptIn()).toThrow(/CLERK_SECRET_KEY is not set/);
  });

  it("refuses a remote Supabase URL unless marked disposable", () => {
    vi.stubEnv("E2E_SIGNED_IN", "1");
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_value");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(() => requireOptIn()).toThrow(/must be a local Supabase stack/);
    vi.stubEnv("E2E_ALLOW_REMOTE_DB", "1");
    expect(() => requireOptIn()).not.toThrow();
  });

  it("refuses an external E2E_BASE_URL unless marked disposable", () => {
    vi.stubEnv("E2E_SIGNED_IN", "1");
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_value");
    vi.stubEnv("E2E_BASE_URL", "https://preview.example.com");
    expect(() => requireOptIn()).toThrow(/E2E_BASE_URL points at an external/);
  });
});

describe("e2e/auth-redirect.spec.ts", () => {
  it("guards the Google sign-in test with requireOptIn", async () => {
    // The widget needs a real Clerk instance, so with placeholder keys the
    // test must skip, not fail. Check the guard is the first statement.
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("e2e/auth-redirect.spec.ts", "utf8");
    expect(source).toMatch(
      /test\(\s*"the sign-in page offers Google[^"]*",\s*async \(\{\s*page,?\s*\}\) => \{\s*requireOptIn\(\);/
    );
  });
});
