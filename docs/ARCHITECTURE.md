# BrewRoute Architecture

> Next.js App Router · TypeScript · Supabase (PostgreSQL) · Claude Agent SDK  
> Roles: `USER` (Explorer), `ADMIN` (Organizer). **Active season** = the single row with `status = ACTIVE`.  
> HTTP codes are Server Action / Route Handler results. Google OAuth via Clerk. UI state is never the authority.  
> System diagram (Mermaid): [`README.md` → Architecture](../README.md#architecture).

## 1. Next.js App Router Directory & Route Protection

```
app/
  layout.tsx                  # root shell, next/font, providers
  page.tsx                    # PUBLIC   /              EXPLORE
  stamp/page.tsx              # USER     /stamp         STAMP
  concierge/page.tsx          # USER     /concierge     CONCIERGE
  admin/
    layout.tsx                # ADMIN gate for /admin/*
    page.tsx                  #          /admin         STREETSCAPE
    cafes/page.tsx            #          /admin/cafes   CAFÉS
    raffle/page.tsx           #          /admin/raffle  RAFFLE
  actions/                    # Server Actions: Zod, then RBAC, then SQL
  sign-in/
    layout.tsx                # ClerkProvider (scoped; root layout has none yet)
    [[...sign-in]]/page.tsx   # Clerk <SignIn> (Google only) + /sign-in/sso-callback
middleware.ts                 # clerkMiddleware → lib/auth/middlewareResponse.ts
lib/auth/
  rbac.ts                     # pure route decisions: next | 302 | 403
  middlewareResponse.ts       # Clerk auth() → session → explicit 302 / 403
```

| Path | Who | No session | `USER` | `ADMIN` |
| :--- | :--- | :--- | :--- | :--- |
| `/`, `/sign-in/*` | Public | `200` | `200` | `200` |
| `/stamp`, `/concierge` | Explorer | Middleware `302` → `/sign-in` → Google | `200` | `200` |
| `/admin/*` | Organizer | Middleware `302` → `/sign-in` → Google | Middleware `403` | `200` |

**Auth provider: Clerk** (`@clerk/nextjs` 7, Google as the only sign-in method). Chosen over Auth.js because Supabase verifies Clerk session tokens natively (third-party auth), so the app never signs Supabase JWTs itself.

**Middleware** (`middleware.ts`) runs `clerkMiddleware` on Clerk's recommended matcher: every route except Next internals and static files, plus `/(api|trpc)(.*)`. A third entry always runs it for `/admin`, `/stamp` and `/concierge` paths, in any letter case and even with a static extension (`/admin/export.csv`), and for any percent-encoded path; `lib/auth/middlewareMatcher.test.ts` checks this with Next's own matcher compiler. It runs everywhere so Server Actions and Server Components can call `auth()`. `lib/auth/rbac.ts` decides what is protected. The middleware is the first gate, not the only one: every `/admin` Route Handler and Server Action still checks the role itself (ADR-1).

- **Path matching** is segment-exact after decoding, lowercasing and collapsing slashes. `/admin`, `/admin/…`, `/ADMIN`, `//admin` and `/%61dmin` are admin paths; `/administrator` and `/stampede` aren't. Malformed `%` encodings are treated as admin (fail closed).
- **Missing session** → explicit `302` (Next and Clerk default to `307`) to `/sign-in?redirect_url=<path+query>`. `redirect_url` is always a same-origin relative path: `safeReturnTo` rejects `//host`, `/\host`, absolute URLs, `javascript:` and control characters, and falls back to `/`. Clerk returns the user there after Google, so a check-in comes back to that café.
- **Session role `USER` on `/admin/*`** → plain `403 Forbidden`. Signed out on `/admin/*` is a `302` first, never a `403`.
- **Public routes** (`/`, `/sign-in`) skip `auth()`. Signed-out visitors get the grayscale streetscape, map and passport; the header reads `SIGNED OUT`.

**Session claim contract** (the Clerk session token doubles as the Supabase JWT):

| Claim | Value | Used by |
| :--- | :--- | :--- |
| `sub` | Clerk user id (`user_…`) | Supabase: maps to `users.auth_subject` (PR #20, §2) |
| `role` | `"authenticated"`, added by Clerk's Supabase integration | PostgREST Postgres role |
| `app_role` | `"USER"` \| `"ADMIN"` from `{{user.public_metadata.role}}` (custom session claim) | Middleware routing only. Only the exact string `ADMIN` grants admin; missing or other values are `USER`. |

RLS never reads `app_role`; it reads `users.role` from the database. If the two disagree, the worst case is an organizer page that loads while its mutations are rejected. Promoting an organizer must set both (Issue #9).

**Environment** (`.env.local`, never committed; pulled with `npx clerk env pull`): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`. The sign-in URL is passed in code (`SIGN_IN_PATH`), not via env.

**Server Actions** load the session again on every call:

- No session on a `USER` mutation (`createReview`, `deleteReview`) → `302` via `signInRedirect(returnTo)` from `lib/auth/rbac.ts`, the same sign-in contract as the middleware (AC 6.4). Public reads stay `200`.
- Role ≠ `ADMIN` on season, café, or raffle mutations → `403`.
- `USER` deleting another user's review → `403`. Deleting one's own review → `200` and stamp counts are recomputed.
- `signOut` → `200`. Storefronts, pins, and cards return to grayscale.

## 2. PostgreSQL (Supabase) Database Schema & RLS Overview

Keys are `uuid`. Timestamps are `timestamptz`. Stored text has `<` and `>` stripped by Zod, and `CHECK`s reject any that slip through. Source of truth: `supabase/migrations/`.

`users`: `id` internal `uuid` PK (target of every FK), `auth_subject` unique `text` (the Clerk user id from the token `sub`, `user_…`; it is not a uuid, so `auth.uid()` is never used), `role` (`USER` or `ADMIN`, default `USER`), `display_name` (the `"(you)"` label is rendered, not stored). Rows are created on first use by `public.ensure_current_user(p_display_name)` (Issue #7), called with the user's own Clerk token, so no secret key is needed. It is `security definer` with an empty `search_path`, `EXECUTE` for `authenticated` only, and takes identity only from the token `sub`. It returns an existing row unchanged, creates nothing when the row is missing and the name is null, never sets `role` (the default `USER` applies), and cleans the name like `users_display_name_check`. `lib/auth/session.ts` calls it with a null name first and fetches the Clerk name only when the row is missing. Clients never write `users` directly.

### `seasons`

| Column | Notes |
| :--- | :--- |
| `id` | PK. |
| `name`, `theme` | Name length ≥ 3 after trim. |
| `status` | `DRAFT` \| `ACTIVE` \| `ARCHIVED`. Exactly one `ACTIVE`. Clients never write it directly; it changes only through `activate_season`. |
| `min_checkins`, `winner_count` | Integers ≥ 1. Locked once drawn. |
| `public_seed` | Default `<NAME-SLUG(≤16)>-<YEAR>`. Locked once drawn. |
| `pool_snapshot` | `jsonb`. Eligible user ids frozen at draw time. Written only by the server (`service_role`). |
| `raffle_drawn_at` | Null until the raffle is finalized. Written only by the server (`service_role`). |
| `winners` | `jsonb` ordered ids. Tickets render `BR-<SEASON>-00N`. Written only by the server (`service_role`). |

Create inserts `DRAFT` and selects it as the managed season. **Set active** calls `activate_season` with the organizer's own token; it sets the target to `ACTIVE` and the previous `ACTIVE` row to `ARCHIVED`. **Run transparent raffle** (`runRaffle`, #12) computes the draw on the server and writes `pool_snapshot`, `winners` and `raffle_drawn_at` once with the secret key.

### `cafes`

| Column | Notes |
| :--- | :--- |
| `id` | PK. |
| `season_id` | FK → `seasons.id`. |
| `name` | Required, ≤ 80. |
| `address` | Required. |
| `latitude`, `longitude` | Numeric. Lat ∈ [−90, 90], lng ∈ [−180, 180]. |
| `tags` | `text[]`, at least one. |
| `sort_order` | Stop labels `01…`. Pastel cycle is `index % 4`. |
| `deleted_at` | Soft delete. **Remove** sets it (`200`); **Restore** clears it (`200`). |

Live maps, the streetscape, and the passport omit rows where `deleted_at` is set. Their reviews stay in the archive and the café name renders `"(retired)"`.

### `reviews`

| Column | Notes |
| :--- | :--- |
| `id` | PK. |
| `user_id` | FK → `users.id`. |
| `cafe_id` | FK → `cafes.id`. |
| `season_id` | FK → `seasons.id`. The active season at check-in. |
| `coffee_quality`, `ambiance`, `workspace_friendliness` | Integers ∈ [1, 5]. |
| `note` | Trimmed, 10–500 characters. |
| `created_at` | Archive order is newest first. |

Raffle eligibility is `COUNT(DISTINCT cafe_id)` for that user and season, compared with `min_checkins`. A second review of the same café is stored (`201`) and does not add a stamp.

### Constraints, indexes & triggers

| Rule | Enforcement |
| :--- | :--- |
| Season name ≥ 3 after trim (≤ 80); `min_checkins`, `winner_count` ≥ 1; `public_seed` 1–64 chars | `CHECK` (`23514` → action `400`) |
| At most one `ACTIVE` season (ADR-2) | Partial unique index `seasons_single_active` (`23505`) |
| Exactly one `ACTIVE` season | `public.activate_season(id)` RPC archives the old row and activates the target in one transaction; `PT403` non-admin, `PT404` missing. `security definer`, `search_path = ''`, `EXECUTE` for `authenticated` only. It authorizes **only** with `private.is_admin()`: a definer function can't see the caller's Postgres role, so the token's `role`, `app_role` and `auth.role()` are never trusted. |
| Concurrent activations | `pg_advisory_xact_lock` plus `select … for update` on the target row: a second caller waits for the first to commit instead of failing on `23505` |
| New seasons are `DRAFT`; status changes only by activation | `status` is neither insertable nor updatable by clients |
| Raffle results are server-written | `pool_snapshot`, `winners`, `raffle_drawn_at` are not updatable by `authenticated`; `service_role` holds an explicit column grant |
| `pool_snapshot`, `winners` are JSON arrays; they and `raffle_drawn_at` are set together | `CHECK` |
| Raffle lock (AC 3.2 / 3.6) | Trigger `seasons_raffle_lock`: after `raffle_drawn_at` is set, changing `min_checkins`, `winner_count`, `public_seed`, `pool_snapshot`, `winners`, or `raffle_drawn_at` raises `PT409` (PostgREST → HTTP `409`). The action also returns `409`. |
| Café name 1–80, address non-blank, lat ∈ [−90, 90], lng ∈ [−180, 180], ≥ 1 non-empty tag | `CHECK` |
| Unique stop order per season | `unique (season_id, sort_order)` `deferrable initially deferred` (reorder in one transaction) |
| No hard delete of cafés (ADR-3) | No `DELETE` grant, plus trigger `cafes_no_hard_delete` that also blocks the secret key |
| Review season = café's season | Composite FK `(cafe_id, season_id)` → `cafes (id, season_id)` |
| Scores 1–5; note 10–500, already trimmed (AC 5.2) | `CHECK` **and** Zod (both layers) |
| FK delete behaviour | `on delete restrict` everywhere; seasons and cafés are never deleted |
| Eligibility / archive queries | Indexes `reviews (season_id, user_id, cafe_id)` and `reviews (created_at desc)` |

### Identity & JWT contract

Supabase must receive a JWT with `role = "authenticated"` and `sub = users.auth_subject`. Clerk produces it (#2): Clerk's Supabase integration adds `role: "authenticated"`, and `supabase/config.toml` trusts the Clerk instance under `[auth.third_party.clerk]`. Clerk's custom `app_role` claim is used for middleware page routing only. Authorization never trusts a role claim from the token:

- `private.current_user_id()` maps `auth.jwt() ->> 'sub'` to `users.id`; `reviews.user_id` defaults to it.
- `private.is_admin()` reads `users.role` from the database, so a promotion or demotion takes effect on the next query.

Both are `security definer` with an empty `search_path`, in the non-exposed `private` schema. `auth.role()` only reads the `role` claim, so nothing here relies on it.

### RLS

RLS is on for all four tables. Supabase's default table grants are revoked; only the grants below exist. The secret key (`service_role`) bypasses RLS and is server-only.

| Table | `anon` | `USER` | `ADMIN` |
| :--- | :--- | :--- | :--- |
| `users` | `id`, `display_name` only | same | same (role changes are server-only) |
| `seasons` | `SELECT` non-`DRAFT` | same | `SELECT` all; `INSERT`; `UPDATE` of `name`, `theme`, `min_checkins`, `winner_count`, `public_seed` only (status via `activate_season`; raffle results server-only) |
| `cafes` | `SELECT` cafés in non-`DRAFT` seasons, **including soft-deleted** (archive `"(retired)"`, AC 2.6) | same | `SELECT` all; `INSERT`; `UPDATE` (Remove / Restore set `deleted_at`) |
| `reviews` | `SELECT` all | `INSERT` own (`user_id` = caller, season `ACTIVE`, café not deleted); `DELETE` own | same as `USER` |

- No role may `DELETE` seasons or cafés, `UPDATE` reviews, or write `users`. Deleting someone else's review affects 0 rows; the action reports `403`.
- Only `service_role` writes `pool_snapshot`, `winners` and `raffle_drawn_at`; the `PT409` lock then makes the first draw final.
- Live maps, the streetscape, and the passport read the `public.active_cafes` view (`security_invoker`): cafés in the `ACTIVE` season with `deleted_at is null`, ordered by `sort_order`.
- Tests: `supabase/tests/database/*.test.sql` (pgTAP, `npx supabase test db`).

## 3. Server Actions & API Route Contracts

`Zod` runs before any query. `400` returns inline field errors and leaves the modal open.

| Action | Role | OK | Reject |
| :--- | :--- | :--- | :--- |
| `createSeason` | ADMIN | `201` `DRAFT` + seed | `400` name or counts; `403` |
| `setActiveSeason` | ADMIN | `200` one `ACTIVE` | `403` |
| `createCafe` | ADMIN | `201` on managed season | `400` Zod; `403` |
| `updateCafe` | ADMIN | `200` | `400` Zod; `403` |
| `softDeleteCafe` | ADMIN | `200` sets `deleted_at` | `403` |
| `restoreCafe` | ADMIN | `200` clears `deleted_at` | `403` |
| `previewRaffle` | ADMIN | `200` no write; same inputs, same winners | `403` |
| `runRaffle` | ADMIN | `200` writes `winners`, `pool_snapshot`, `raffle_drawn_at` | `409` if already drawn; `403` |
| `verifyRaffle` | ADMIN | `200` replay snapshot; `✓` or `✗` | `403` |
| `updateRaffleConfig` | ADMIN | `200` while undrawn | `409` on `min_checkins`, `winner_count`, `public_seed` after draw; `403` |
| `createReview` | USER | `201` first stamp or extra note | `400` scores or note, or café not live in the active season; `302` if signed out; `403` if RLS denies; `500` otherwise |
| `deleteReview` | USER | `200` own row; recount stamps | `403` another user; `302` if signed out |
| `signOut` | session | `200` | — |
| `getExplore` | public | `200` cafés, averages, stamp overlay | — |
| `listReviews` | public | `200` newest first; optional season | — |
| `planRoute` | USER | `200` itinerary + tool log | `400` budget or mode; `302` if signed out; `429` over the per-user plan limit |

**Zod boundaries**

- Season: `name` ≥ 3 after trim; `min_checkins` and `winner_count` are integers ≥ 1.
- Café: `name` 1–80; `address` non-empty; lat/lng numeric and in range; `tags.min(1)`.
- Review: each score is an integer 1–5; `note` is 10–500 after trim and sanitizing.
- Concierge: `timeBudget ∈ {60, 90, 120, 180}` (default 120); `mode ∈ {"foot", "bike"}`.

**`createReview` result** (`app/actions/reviews.ts` → `lib/reviews/createReview.ts`). Actions return their status in the body instead of throwing or redirecting, so the client decides what to show:

| Status | Body | Client |
| :--- | :--- | :--- |
| `302` | `{ location }`: `/sign-in?redirect_url=%2F%3Fcafe%3D<id>` (or `/` when the id isn't a uuid) | `location.assign(location)`; EXPLORE reopens the drawer from `?cafe=` (AC 5.1) |
| `400` | `{ fieldErrors: { cafeId?, coffeeQuality?, ambiance?, workspaceFriendliness?, note? }, formError? }` | Inline errors by field; `formError` when the café is retired or no season is active |
| `201` | `{ review, firstStamp, uniqueCafes }`: `review` is the `Review` type with `authorName` | `firstStamp` runs the 500 ms unlock (AC 5.4); a repeat review has `firstStamp: false` and the same `uniqueCafes` (AC 5.5) |
| `403` / `500` | `{ formError }` | Toast; the server logs only the error code |

Order: Clerk session (no query) → Zod → `ensure_current_user` → `active_cafes` → insert with `user_id` from its column default. The note is measured with `noteLength` (code points, like `char_length`); the drawer's `n/500` counter should use `noteLength` and `NOTE_MAX` from `lib/validations/review.ts`.

**Organizer season and café actions** (`app/admin/actions/{seasons,cafes}.ts` → `lib/admin/organizer.ts`, Issue #9). The UI imports the same types through `components/admin/contracts.ts`. Results go in the body:

| Action | OK | Reject |
| :--- | :--- | :--- |
| `createSeason(input)` | `201 { season }` (`DRAFT`) | `400 { fieldErrors: { name?, theme?, minCheckins?, winnerCount? }, formError? }`; `403` / `500 { formError }` |
| `setActiveSeason(seasonId)` | `200 { season }` (`ACTIVE`) | `403` / `404` / `500 { formError }` |
| `createCafe(seasonId, input)` | `201 { cafe }` | `400 { fieldErrors: { name?, address?, latitude?, longitude?, tags? }, formError? }`; `403` / `404` / `500` |
| `updateCafe(cafeId, input)` | `200 { cafe }` | as `createCafe`; a retired café is `400 { fieldErrors: {}, formError }` (restore first) |
| `softDeleteCafe(cafeId)` / `restoreCafe(cafeId)` | `200 { cafe }`, idempotent | `403` / `404` / `500 { formError }` |

**Order of checks.** Each action runs:

1. The Clerk session, with no query. A signed-out caller gets `403`, because these actions have no `302`; the middleware already redirects on the page.
2. The id check: a non-GUID gives `404`.
3. Zod, which gives `400`. Latitude and longitude must be finite (`NaN` and `±Infinity` are rejected), text goes through `sanitizeLabel`, which strips `<`, `>`, control, zero-width and bidi-override characters, and lengths are counted in code points like `char_length`. Tags are trimmed and de-duplicated, with between 1 and 20 tags of up to 40 characters each.
4. `ensure_current_user`, where `users.role` must be `ADMIN`; otherwise `403`. Clerk's `app_role` is never trusted here.
5. SQL with the user-scoped client, so RLS `private.is_admin()` checks again. No service-role key is used.

**How each action writes:**

- **`createSeason`:** inserts without `status`, so the column default `DRAFT` applies. `public_seed` is `<NAME-SLUG(≤16)>-<YEAR>`: the name is upper-cased with accents folded, each run of other characters becomes one `-`, the result is cut to 16 characters (or `SEASON` if nothing is left), and the UTC year is added. Example: `AUTUMN-CRAWL-2026`.
- **`setActiveSeason`:** only calls `activate_season`.
- **`createCafe`:** uses stop `max(sort_order) + 1` over every café in the season, retired ones included, and retries a `23505` race up to 3 times.
- **Remove / Restore:** only change `deleted_at`.

**Database errors:**

| Code | Result |
| :- | :- |
| `42501` / `PT403` | `403` |
| `PT404` / `23503` | `404` |
| `23514` | `400` |
| anything else | `500` |

Only the step name and the code are logged.

`[TODO: Teammate to finalize]` which reads are Server Actions vs Route Handlers.

## 4. AI Concierge Tooling Architecture (Claude Agent SDK)

`/concierge` calls the three tools in a fixed order and prints each step (`lib/concierge/`). Scoring, pruning, and stop order stay in tool code. The tools are not registered with the model and the model never chooses or orders them: `planRoute` runs them itself, then hands a copy of the finished itinerary to an optional narrator, which writes a short reply. A narrator failure still returns the route with `narrative: null`.

Wiring (`app/concierge/actions.ts`): the data source and season lookup (`lib/concierge/supabaseSource.ts`) use the caller's Clerk-token client. The narrator (`lib/concierge/claudeNarrator.ts`) calls Claude Opus 5.5 at low effort with default refusal fallbacks, gets the explorer's prompt as JSON data, and has no tools. It runs only when the server-only `ANTHROPIC_API_KEY` is set.

Order (`lib/concierge/planRoute.ts`): Clerk session (`302` → `/sign-in?redirect_url=%2Fconcierge`) → Zod (`400`) → rate limit (`429`) → active season (`400` with `formError` when none) → tools → narrator. Database failures are `500`; the server logs only the step and error code.

**Rate limit (Issue #31).** Each plan spends one call from a per-user budget that holds across serverless instances, so a script can't loop the action into Claude spend or database load.

- **Storage:** `private.rate_limits` keeps one fixed-window counter per (`users.id`, bucket). `private.rate_limit_buckets` holds the limits; `concierge_plan` is **10 plans per user per 600 s**. Change a limit with a new migration. Both tables have RLS on and no grants for `anon`, `authenticated` or `service_role`.
- **RPC:** `public.consume_rate_limit(p_bucket)` returns `(allowed, remaining, retry_after_seconds)`. It is `security definer` with an empty `search_path` and `EXECUTE` for `authenticated` only. Identity comes only from `private.current_user_id()`, and it has no user-id parameter. It increments with one `INSERT … ON CONFLICT DO UPDATE`, so concurrent calls count exactly. Denied calls stop counting at `max + 1` and don't extend the window. Errors: `42501` with no `users` row (or anon), `22023` for an unknown bucket.
- **Wiring:** `planRouteAction` ensures the `users` row with `ensure_current_user` (the same `getExplorerSession` as EXPLORE), then calls `consumeConciergeRateLimit` (`lib/concierge/supabaseSource.ts`) with the caller's Clerk-token client. `planRoute` calls the injected `consumeRateLimit()` after Zod and before the season lookup, any tool query and the Claude call.
- **Denied:** `429 { formError }`, "You've planned a lot of routes. Try again in about N minutes", with N = `ceil(retry_after_seconds / 60)` (at least 1). `ConciergeView` shows it in the form alert. The server logs only `rateLimit` and `429`; no user ids, prompts or tokens.
- **Limiter error:** the route is still planned, but narration is skipped (`narrative: null`). The reads are ones RLS already allows, and an outage can't turn into unlimited Claude spend. The server logs `rateLimit` and the error code.

```ts
interface ConciergeDataSource { // user-scoped client, read-only, RLS applies
  listLiveCafes(seasonId: string): Promise<Cafe[]>;   // active_cafes
  listReviews(cafeIds: readonly string[]): Promise<Review[]>;
}
interface GetSeasonalCafesInput { seasonId: string; tags: string[] } // chips + prompt keywords
interface SeasonalCafe {
  id: string; name: string; latitude: number; longitude: number;
  tags: string[]; avgRating: number | null; // 1 decimal; null scores as 3
}
interface GetSeasonalCafesOutput {
  cafes: SeasonalCafe[]; // tag match in stop order; if none, all live cafés
  fallback: boolean;     // true when no tag matched
}
interface SearchCafeReviewsInput { cafeIds: string[]; keywords: string[] }
interface ReviewHit { cafeId: string; note: string; matched: boolean }
interface SearchCafeReviewsOutput { reviews: ReviewHit[] } // newest first
interface RouteCafe {
  id: string; name: string; latitude: number; longitude: number;
  score: number; citation: string;
}
interface CalculateRouteOrderInput { cafes: RouteCafe[]; mode: "foot" | "bike" }
interface RouteStop { cafeId: string; name: string; legKm: number; citation: string }
interface CalculateRouteOrderOutput {
  stops: RouteStop[]; totalKm: number; totalMinutes: number; // first legKm is 0
}
```

Score is `(avgRating ?? 3) + 1.2 * matchingNotes + 0.6 * tagOverlap`. Keep the top 4 (ties by id), then drop the lowest score until `travelMinutes + 20 * stopCount ≤ timeBudget`, always leaving at least one stop. Distance is Haversine (R = 6371 km) × `1.25`. Speed is `4.8 km/h` (Foot) or `14 km/h` (Bike). `calculateRouteOrder` orders that set by nearest neighbour. Each stop cites its newest matching note, then `Rated N.N / 5`, then `No ratings yet`.

- **Keywords:** the prompt and chips are lowercased and split on anything that isn't a Unicode letter or digit (so `<` and `>` never survive). Words under 3 letters and stopwords are dropped, duplicates removed, at most 12 kept.
- **Tag match:** a term matches a café tag when it equals the whole tag or one whole word of it, ignoring case (`quiet` matches `Quiet / Reading`; `read` does not). `tagOverlap` counts each café tag once.
- **Note match:** a review matches when one of its whole words equals a keyword (`fruit` does not match `Fruity`).
- **Tie-breaks:** the route starts at the highest score, ties by lower id. Each next stop is the nearest unvisited one; equal distances (within 1 mm) go to the higher score, then the lower id.

**Show route on map** links to `/?route=<id>,<id>,…` (café ids in stop order). `app/page.tsx` parses it with `lib/concierge/routeParam.ts`: at most 4 uuids, no repeats, and any bad entry drops the whole param. Coordinates always come from the live cafés already loaded, never from the URL; ids retired since planning are skipped. The overlay feeds `CityMap`'s existing `routeOverlay` prop (dashed burgundy `6 4` polyline) and highlights stop 1. `ExploreView` is keyed by the route, so a new route clears tag filters, and shows a dismissible `Concierge route plotted` banner.

### Deterministic raffle (`mulberry32` + Fisher–Yates)

Shared by preview (no write), run (persist), and verify (replay `pool_snapshot`).

1. Eligible ids are users with enough unique cafés. Sort them lexicographically.
2. Hash `public_seed` and seed `mulberry32`.
3. Fisher–Yates shuffle with that PRNG.
4. Take `min(winnerCount, pool.length)`. An empty pool issues no tickets; a short pool means everyone eligible wins.

```ts
function mulberry32(seed: number): () => number;
function drawWinners(userIds: string[], publicSeed: string, winnerCount: number): string[];
```

`[TODO: Teammate to finalize]` the stable 32-bit hash of `public_seed` and the `pool_snapshot` JSON shape. Vitest covers `drawWinners`, Zod, and the pruner; Playwright covers the `302`, `403`, and `409` paths. Coverage target ≥ 70%.
