import { test } from "@playwright/test";
import {
  SIGNED_IN_SKIP_REASON,
  hasSignedInFixture,
  notWritten,
} from "./fixtures";

// AC 1.1: a signed-in USER on /admin/* gets 403 Forbidden from the middleware.
// The signed-out half (302, never 403) runs in auth-redirect.spec.ts; the
// USER half needs a Clerk session for a non-ADMIN test account.
test("signed-in USER on /admin and /admin/cafes → 403", async () => {
  test.skip(!hasSignedInFixture(), SIGNED_IN_SKIP_REASON);
  throw new Error(notWritten("admin 403"));
});
