import { test } from "@playwright/test";
import {
  SIGNED_IN_SKIP_REASON,
  hasSignedInFixture,
  notWritten,
} from "./fixtures";

// AC 6.1 / AC 6.2: the Community review archive lives on /stamp, which
// requires a session (signed out it is the 302 covered in
// auth-redirect.spec.ts). Filtering by Season and the live "N results"
// counter need a signed-in user and seeded reviews in two seasons.
test("Season filter narrows the archive and updates N results", async () => {
  test.skip(!hasSignedInFixture(), SIGNED_IN_SKIP_REASON);
  throw new Error(notWritten("archive filter"));
});
