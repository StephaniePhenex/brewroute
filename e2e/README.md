# BrewRoute E2E (Playwright, Issue #10)

| Journey (CLAUDE.md §4)                   | Spec                                            | Tier                                         |
| :--------------------------------------- | :---------------------------------------------- | :------------------------------------------- |
| OAuth `302` (signed out)                 | `auth-redirect.spec.ts`                         | `@public`                                    |
| Public EXPLORE `200`, locked storefronts | `auth-redirect.spec.ts`, `stamp-unlock.spec.ts` | `@public`                                    |
| Sign-in page offers Google               | `auth-redirect.spec.ts`                         | opt-in (`requireOptIn`): real Clerk instance |
| Stamp unlock (`201`, colour unlock)      | `stamp-unlock.spec.ts`                          | signed in (USER)                             |
| Archive Season filter + `N results`      | `archive-filter.spec.ts`                        | signed in (USER)                             |
| Admin `403` for USER, `200` for ADMIN    | `admin-access.spec.ts`                          | signed in (USER, optional ADMIN)             |
| Raffle `409`                             | `raffle-lock.spec.ts`                           | skipped until Issue #12 merges               |

## Public tier (no accounts, no secrets)

CI job `e2e-public` runs on every pull request:

1. It starts a throwaway local Supabase stack with `supabase start`, which applies `supabase/migrations` and `supabase/seed.sql`.
2. It builds the app with placeholder Clerk keys. The publishable key encodes the unresolvable domain `clerk.e2e.invalid`, and the secret is a dummy. Signed-out requests never call Clerk, so the middleware's real `302` / `200` logic runs.
3. It runs `npm run test:e2e -- --grep @public`.

To run it locally you need Docker:

```bash
npx supabase@3.5.0 start
# export NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY from `npx supabase status`
# export the placeholder Clerk keys from the e2e-public job in .github/workflows/ci.yml
npm run build && npm run test:e2e -- --grep @public
```

## Signed-in tier (opt-in)

This tier needs a Clerk **development** instance. It must be the one trusted by `supabase/config.toml` (`[auth.third_party.clerk]`), so Supabase accepts its session tokens. It also needs two test users:

| Account                             | Clerk setup                                                                        | Database                                                                                                |
| :---------------------------------- | :--------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| USER (`E2E_USER_EMAIL`)             | Any test email, e.g. `e2e-user+clerk_test@example.com`. No `public_metadata.role`. | Created on first sign-in by `ensure_current_user` (role `USER`).                                        |
| ADMIN (`E2E_ADMIN_EMAIL`, optional) | `public_metadata.role = "ADMIN"`                                                   | After its first sign-in, set `users.role = 'ADMIN'` for its `auth_subject` **in the local stack only**. |

Sign-in uses `@clerk/testing`. `clerkSetup()` fetches a testing token. `clerk.signIn({ emailAddress })` then creates a sign-in token through the Backend API (ticket strategy), so no password or Google consent screen is involved.

The journeys write a review, so `e2e/fixtures.ts` refuses to run them unless `NEXT_PUBLIC_SUPABASE_URL` is a loopback address. To point them at another disposable database, set `E2E_ALLOW_REMOTE_DB=1`. Start from a fresh `supabase db reset` each run: the stamp journey needs an unstamped café.

| Variable                                            | Where in CI                                    |
| :-------------------------------------------------- | :--------------------------------------------- |
| `E2E_ENABLED=true`                                  | repository variable (turns the `e2e` job on)   |
| `E2E_CLERK_PUBLISHABLE_KEY`, `E2E_CLERK_SECRET_KEY` | repository secrets (development instance only) |
| `E2E_USER_EMAIL`, `E2E_ADMIN_EMAIL`                 | repository variables                           |

Locally, export the same values as `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `E2E_SIGNED_IN=1`, `E2E_USER_EMAIL` and optionally `E2E_ADMIN_EMAIL`. `@clerk/testing` is called with `dotenv: false`, so it never reads `.env*` files itself.
