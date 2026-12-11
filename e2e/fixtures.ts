// Signed-in journeys need a Clerk test user (Clerk testing token plus a
// dedicated USER and ADMIN account) and a seeded, disposable Supabase
// database. None is provisioned yet, so those specs are skipped with this
// reason instead of faking a session. Set E2E_SIGNED_IN=1 only once
// @clerk/testing sign-in helpers and a seed exist; the skipped specs then
// fail loudly until they are written, rather than passing silently.
export const SIGNED_IN_SKIP_REASON =
  "needs a Clerk test user and a seeded test database (Issue #10 follow-up)";

export function hasSignedInFixture(): boolean {
  return process.env.E2E_SIGNED_IN === "1";
}

/** Failure message for a journey whose fixture exists but steps do not. */
export function notWritten(journey: string): string {
  return `E2E_SIGNED_IN=1 but the ${journey} journey is not written yet`;
}
