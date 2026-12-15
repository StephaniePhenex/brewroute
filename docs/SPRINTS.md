# BrewRoute Sprint Plan

Pair plan for `StephaniePhenex/brewroute`. Two sprints. Sprint 1 is two independent tracks. Sprint 2 integrates those tracks, then runs exactly two features in separate git worktrees.

Source of truth: `CLAUDE.md`, `docs/prd.md`, `docs/user_stories.md`, `docs/Design.md`, `docs/ARCHITECTURE.md`.

## Current baseline

The repo is the Next.js 15.5.29 App Router scaffold (`strict: true`, Tailwind v4, no `src/`).

| Present | Not present yet |
| :--- | :--- |
| `app/layout.tsx`, `app/page.tsx`, `app/globals.css` (default Geist fonts and starter page) | `middleware.ts`, `lib/`, `supabase/`, `components/` |
| `docs/prd.md`, `docs/user_stories.md`, `docs/Design.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` | `app/stamp`, `app/concierge`, `app/admin` |
| `.claude/settings.json` | Vitest, Playwright, Leaflet, Supabase, Clerk |

`docs/ARCHITECTURE.md` still has `[TODO: Teammate to finalize]` markers for SQL DDL / RLS, the auth session shape, and the raffle seed hash. Sprint 1 Backend closes those markers.

## Pair ownership

| | Partner A — Backend / Infra | Partner B — Frontend / UI |
| :--- | :--- | :--- |
| Sprint 1 | Schema, RLS, auth middleware, raffle engine | Tokens, fonts, storefronts, EXPLORE shell |
| Sprint 2 integration | Check-in server contract, organizer actions, CI | Check-in drawer, review archive, organizer screens except raffle |
| Sprint 2 worktree | Issue 12 — raffle dashboard | Issue 11 — concierge |

Neither partner pushes to `main`. Branches are `feat/issue-1-<slug>` through `feat/issue-12-<slug>`.

### File boundary

Sprint 1 tracks do not edit the same feature files. `package.json` and `package-lock.json` are the only shared files. Add dependencies in separate PRs and rebase. Do not edit them during the Sprint 2 worktree window except for the concierge SDK (Issue 11 only).

| Path | Sprint 1 owner |
| :--- | :--- |
| `supabase/**`, `docs/ARCHITECTURE.md` (DDL / RLS sections), `middleware.ts`, `lib/auth/**`, `app/sign-in/**`, `lib/raffleEngine.ts`, `lib/raffleEngine.test.ts` | Partner A |
| `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `components/storefront/**`, `components/explore/**`, `components/map/**`, `lib/types/**`, `lib/mocks/**` | Partner B |

## PR rules (every issue)

Review with **C.L.E.A.R.** before merge:

| | Gate |
| :--- | :--- |
| **C**orrectness | Listed `AC X.Y` items pass. Status codes match `docs/user_stories.md`. |
| **L**ayering | The diff stays inside this issue's owned paths. |
| **E**vidence | Tests cover the AC. Strict TDD issues contain a `test:` commit before any `feat:` commit. `lib/` logic stays at or above 90% coverage. Repo-wide target is 70%. |
| **A**ccess | `302` / `403` / `409` are enforced on the server. Inputs use Zod. No `.env` files. Admin checks are not UI-only. |
| **R**eadability | TypeScript strict, no `any`. Ink `#3B2621`, cream `#F5EFE6`, hard-offset shadows, fonts via `next/font` only. |

Paste this at the end of every PR:

```md
## C.L.E.A.R.
- Correctness:
- Layering:
- Evidence:
- Access:
- Readability:

## AI Disclosure
- % AI-generated:
- Tools/Models used:
- Human verification applied:
```

Strict TDD (`CLAUDE.md`): commit a failing Vitest test mapped to the AC (`test:`), then the minimum implementation (`feat:`), then cleanup (`refactor:`). Issues marked **Strict TDD** below follow that order. Others still need tests; they do not need the red commit first.

## Sprint 1 — Separate tracks

**Goal:** Partner A can demonstrate a Supabase schema, a `302` / `403` gate, and a pure raffle draw. Partner B can demonstrate the Wes Anderson EXPLORE streetscape and a CartoDB Positron map from typed mocks. No live check-in, no admin CRUD, no concierge, no persisted raffle.

**Planning checklist**

- [ ] Milestones `Sprint 1` and `Sprint 2` exist on `StephaniePhenex/brewroute`.
- [ ] Each issue below has a milestone, owner, and branch name.
- [ ] Partners confirm the file boundary table and do not open PRs that cross it.
- [ ] Partner A replaces the architecture DDL / RLS TODOs. Partner B does not edit that section.
- [ ] EXPLORE reads `lib/mocks/` only. It does not import Supabase.
- [ ] `CityMap` accepts an optional route overlay prop so Sprint 2 concierge does not edit the map component.

### Backend track (Partner A)

#### Issue 1 — Finalize Supabase DDL and RLS

- **Milestone:** Sprint 1
- **Branch:** `feat/issue-1-supabase-ddl-rls`
- **Owns:** `supabase/migrations/**`, `docs/ARCHITECTURE.md` (replace the DDL / RLS TODO only)
- **Does not edit:** `app/**`, `components/**`, `lib/raffleEngine.ts`
- **Acceptance criteria:**
  - AC 1.5 / AC 1.6 — `seasons.status` is `DRAFT | ACTIVE | ARCHIVED`; a partial unique index allows exactly one `ACTIVE` row.
  - AC 1.5 — `public_seed` can store `<NAME-SLUG(≤16)>-<YEAR>`.
  - AC 2.2 — `cafes.name` ≤ 80, lat ∈ [−90, 90], lng ∈ [−180, 180], `tags` non-empty.
  - AC 2.5 / AC 2.7 — `cafes.deleted_at` is nullable. No hard-delete policy for cafés.
  - AC 3.2 / AC 3.5 — `public_seed`, `pool_snapshot`, `raffle_drawn_at`, `winners` exist.
  - AC 5.2 — review scores are integers 1–5; `note` length is enforced in the database or documented as action-level Zod (state which).
  - RLS matches `docs/ARCHITECTURE.md`: `anon` reads live data; `USER` inserts and deletes only their reviews; `ADMIN` mutates seasons and cafés.
- **Done when:** migrations apply on a local Supabase project and the architecture TODO for DDL / RLS is gone.

#### Issue 2 — Auth and RBAC middleware (`302` / `403`)

- **Milestone:** Sprint 1
- **Branch:** `feat/issue-2-auth-rbac-middleware`
- **Owns:** `middleware.ts`, `lib/auth/**`, `app/sign-in/**` (Clerk; replaces the Auth.js-only `app/api/auth/**`)
- **Does not edit:** explorer or admin UI, `lib/raffleEngine.ts`
- **Acceptance criteria:**
  - AC 1.1 — a signed-in `USER` hitting `/admin/*` gets `403`.
  - AC 5.1 — no session on a protected explorer path or check-in entry returns `302` to `/sign-in?redirect_url=<path+query>` (Clerk, Google), which returns to the café view after sign-in.
  - AC 6.4 — an unauthenticated delete attempt is a `302` to the same OAuth start (action wiring can return the redirect contract; the archive UI is Sprint 2).
  - Architecture route table: `/` stays public; `/stamp` and `/concierge` require a session; `/admin/*` requires `ADMIN`.
- **Done when:** `lib/auth/rbac.ts` is a pure function covered by Vitest (`next` vs `302` vs `403`) and `middleware.ts` calls it. Auth.js vs Clerk is chosen and the architecture session TODO is updated. No admin or stamp pages are built here.

#### Issue 3 — Deterministic raffle engine (**Strict TDD**)

- **Milestone:** Sprint 1
- **Branch:** `feat/issue-3-raffle-engine`
- **Owns:** `lib/raffleEngine.ts`, `lib/raffleEngine.test.ts`
- **Does not edit:** `app/admin/**`, Supabase clients, UI
- **Acceptance criteria:**
  - AC 3.4 — sort eligible ids lexicographically, shuffle with Fisher–Yates driven by `mulberry32` seeded from a stable hash of `public_seed`, take `min(winnerCount, pool.length)` with no out-of-bounds read.
  - AC 3.3 — same seed and same pool always return the same winners. This function does not write.
  - AC 3.7 — a short non-empty pool returns everyone; an empty pool returns no ids.
  - AC 3.8 — `verifyDraw` recomputes from `pool_snapshot`, `public_seed`, and `winner_count` and reports match or mismatch.
- **Done when:** the first commit on the branch is a failing `test:` commit for those AC items, followed by `feat:` and any `refactor:`. `lib/raffleEngine.ts` coverage is ≥ 90%. Persistence, `409`, and ticket UI stay in Issue 12.

### Frontend track (Partner B)

Mocks only. A café passed into the UI is a TypeScript interface in `lib/types/`, populated from `lib/mocks/`. No Supabase import.

#### Issue 4 — Design tokens and five Google fonts

- **Milestone:** Sprint 1
- **Branch:** `feat/issue-4-design-tokens-fonts`
- **Owns:** `app/globals.css`, `app/layout.tsx`
- **Does not edit:** `middleware.ts`, `supabase/**`, `lib/raffleEngine.ts`, `app/page.tsx`
- **Acceptance criteria:**
  - Design YAML colors, radii, and hard-offset shadows are Tailwind v4 `@theme` tokens. Ink is `#3B2621`. Cream is `#F5EFE6`. No `shadow-sm` / `shadow-md` / `shadow-lg`.
  - AC 1.8 tokens exist for badge colors: `ACTIVE` mustard `#D4A84F`, `ARCHIVED` slate `#6B8299`, `DRAFT` paper `#F5EFE6`.
  - `app/layout.tsx` loads Fredoka, Jost, Cormorant Garamond, Space Mono, and Plus Jakarta Sans through `next/font/google`. Geist and any runtime `@import` for fonts are removed.
- **Done when:** the root layout applies those fonts and the starter page inherits the paper canvas. Feature UI is not built in this issue.

#### Issue 5 — Four-stop storefront SVG components

- **Milestone:** Sprint 1
- **Branch:** `feat/issue-5-storefront-svgs`
- **Owns:** `components/storefront/**`
- **Does not edit:** `app/page.tsx` (Issue 6 mounts the component), backend paths
- **Acceptance criteria:**
  - AC 2.8 / Design §2 — `index % 4` cycles Warm Cream, Dusty Rose, Muted Sage, and Warm Ochre, including the frame, trim, and awning details in `docs/Design.md`. `viewBox="0 0 320 274"`.
  - AC 4.2 — a `stamped` prop renders full pastel; `stamped={false}` renders muted grayscale (`lockedBg` / `grayscale(0.95)`).
  - Reduced motion disables the stamp animation.
- **Done when:** the four variants render from props in isolation (a Story-free preview page is unnecessary). No map and no check-in form.

#### Issue 6 — EXPLORE streetscape and CartoDB Positron map shell

- **Milestone:** Sprint 1
- **Branch:** `feat/issue-6-explore-map-shell`
- **Owns:** `app/page.tsx`, `components/explore/**`, `components/map/**`, `lib/types/**`, `lib/mocks/**`
- **Does not edit:** `middleware.ts`, `supabase/**`, `lib/raffleEngine.ts`, `components/storefront/**` internals (import them only)
- **Acceptance criteria:**
  - AC 4.1 — masthead shows `EXPLORE • STAMP • CONCIERGE` with EXPLORE as the burgundy pill. The counter reads `SIGNED OUT` for the mock signed-out state and `X/Y STAMPS` when the mock user is signed in.
  - AC 4.2 / AC 4.4 — one storefront per mock café, then a season title, mustard progress bar, and a `45fr / 55fr` map-and-passport split.
  - AC 4.5 — tag filter is `AND`. Non-matching pins and cards hide. Non-matching storefronts use opacity `0.38`. `All` resets.
  - AC 4.6 / AC 4.7 — stamped vs unstamped pin and card styles; hover or focus highlights storefront, pin, and card together.
  - AC 4.8 — the dossier drawer shows an average, or `No ratings yet` when there are zero reviews (never `NaN`), plus mock notes and Maps links with `rel="noopener noreferrer"`. The check-in form is not submitted in this sprint.
  - Leaflet uses CartoDB Positron (`light_all`) with a sepia treatment. Pins are keyboard focusable. `CityMap` takes an optional route overlay so Issue 11 does not modify this file.
- **Done when:** `/` renders entirely from `lib/mocks/explore.ts`. The map is client-only (`ssr: false`).

### Sprint 1 rituals

**Async standups** (three per partner; post in the issue or the pair channel)

Partner B (Stephanie) entries below are the Sprint 1 async log (2026-11-21 through 2026-11-27). Partner A (Ray) cells are left blank.

| Date | Partner A — yesterday / today / blocker | Partner B — yesterday / today / blocker |
| :--- | :--- | :--- |
| 2026-11-21 | Done: Issue #3 raffle engine, strict TDD: failing tests (`1b19f51`, AC 3.3/3.4/3.7/3.8), then `mulberry32` + Fisher–Yates (`57788d3`), golden draw vector, and refactor (`012b644`).<br>Next: Issue #1 Supabase DDL and RLS.<br>Blockers: None.<br>Claude Code: Drove the red → green → refactor loop with Claude Code; commits carry the Claude co-author trailer. | Yesterday: Drafted PRD, User Stories, Wes Anderson Design System, and ARCHITECTURE.md.<br>Today: Initialized Next.js 15 App Router repo, configured CLAUDE.md (@imports, ADRs, OWASP), and set up Sprint 1–2 issues.<br>Blockers: None.<br>Claude Code: Used `/init` to generate starter `CLAUDE.md` (`4f8e5b7`), structured `@imports`, ADRs, red-green-refactor rules, and OWASP guardrails (`d280e83`). |
| 2026-11-22 | Done: Issue #1 — failing pgTAP tests (`dc831a3`), then schema and single-active index (`98f722a`), `activate_season` and raffle lock, RLS policies and `active_cafes` view (`57c9e6a`); replaced the ARCHITECTURE DDL/RLS TODO. Opened PR #18 (raffle engine).<br>Next: Open PR #20; review Xiaojing's Sprint 1 PRs.<br>Blockers: No Docker locally, so pgTAP could not run on my machine yet.<br>Claude Code: Wrote pgTAP tests before the migrations and kept the RLS contract in ARCHITECTURE.md in sync. | Yesterday:  Initialized Next.js 15 App Router repo, configured CLAUDE.md <br>Today: Finish issue4, issue 5, issue 6 and report for HW4<br>Blockers: waiting for PR review from Ray.<br>Claude Code: Used Claude Code with `PostToolUse` format/typecheck hooks and `Stop` test gate to build Issues #4–#6; authored `/pr-description` and `/clear-review` skills (`.claude/skills/clear-review/SKILL.md`) plus `security-reviewer` sub-agent (`.claude/agents/security-reviewer.md`). Commit `7a50756` added `/clear-review`. |
| 2026-11-23 | Done: Opened PR #20 (Supabase schema and RLS). Reviewed PRs #13, #14, #16 and #17 with checks run on the PR head.<br>Next: Re-review those PRs; start Issue #2 auth.<br>Blockers: Auth.js vs Clerk choice not yet signed off.<br>Claude Code: Ran typecheck/lint/test on exported PR heads and wrote C.L.E.A.R.-style review comments. | Yesterday: Finish issue4, issue 5, issue 6 and report for HW4<br>Today: Create pr description Skill and pr review skill<br>Blockers: waiting for PR review from Ray.<br>Claude Code: Used Claude Code with `PostToolUse` format/typecheck hooks and `Stop` test gate to build Issues #4–#6; authored `/pr-description` and `/clear-review` skills (`.claude/skills/clear-review/SKILL.md`) plus `security-reviewer` sub-agent (`.claude/agents/security-reviewer.md`). Commit `8e08036` upgraded `/clear-review` to v2; merged PR #14 and PR #17. |
| 2026-11-24 | Done: Approved and merged PRs #13, #14, #16 and #17 after re-review.<br>Next: Issue #2 Clerk RBAC middleware.<br>Blockers: Clerk sign-off still pending.<br>Claude Code: Re-checked each fix against the review findings before approving. | Yesterday: Create pr description Skill and pr review skill<br>Today: None<br>Blockers: waiting for PR review from Ray.<br>Claude Code: Used Claude Code with `PostToolUse` format/typecheck hooks and `Stop` test gate to build Issues #4–#6; authored `/pr-description` and `/clear-review` skills (`.claude/skills/clear-review/SKILL.md`) plus `security-reviewer` sub-agent (`.claude/agents/security-reviewer.md`). Merged PR #22 (`221f016`, Issue #6 Explore map shell). |
| 2026-11-25 | | Yesterday: None<br>Today: merged PR 18<br>Blockers: None<br>Claude Code: Verified strict TDD red-green-refactor commit history on PR #18 (raffle engine) and ran `/clear-review` checklists on PR #20 and PR #23. No new commits this day; PR #18 review used the raffle red-green-refactor history. |
| 2026-11-26 | | Yesterday: merged PR 18<br>Today: None<br>Blockers: None<br>Claude Code: Verified strict TDD red-green-refactor commit history on PR #18 (raffle engine) and ran `/clear-review` checklists on PR #20 and PR #23. No new commits this day. |
| 2026-11-27 | Done: Issue #2 — failing RBAC and 302/403 middleware tests (`0c22a5a`), then `clerkMiddleware` wired to RBAC with explicit 302/403 (`b367f78`) and a static-extension matcher fix; opened PR #23. Issue #1: locked season status and raffle results to server writes (`fcc39d6`, tests `6e8a402`).<br>Next: Merge PRs #18, #20 and #23 after review.<br>Blockers: Clerk choice pending Xiaojing's sign-off (`49e1089`).<br>Claude Code: Strict TDD for the auth paths, including a failing matcher test for static-extension bypasses (`ed6c3af`) before the fix. | Yesterday: None<br>Today: Review PR 20, PR23, close sprint 1<br>Blockers: None<br>Claude Code: Verified strict TDD red-green-refactor commit history on PR #18 (raffle engine) and ran `/clear-review` checklists on PR #20 and PR #23. Merge commit `84c7a4a` lands PR #18 on this date in git log. |

**Retrospective**

- What stayed inside the file boundary?
- Which PR crossed a path it did not own?
- What will Sprint 2 integrate first?

## Sprint 2 — Integration, then one worktree pair

**Goal:** Real check-ins, the review archive, and organizer season/café tools read and write Supabase under the Sprint 1 middleware. CI runs typecheck, lint, unit tests, and the critical Playwright paths. After those PRs are on `main`, Partner B and Partner A build the concierge and the raffle dashboard at the same time, in two worktrees, with no shared files.

**Planning checklist**

- [ ] Sprint 1 PRs are merged. `main` has schema, middleware, raffle engine, tokens, storefronts, and the mock EXPLORE shell.
- [ ] Issue 7, Issue 8, Issue 9, and Issue 10 merge before either worktree is created.
- [ ] Parallel issues are only Issue 11 and Issue 12.
- [ ] Worktrees are created from the same `origin/main` with the commands at the end of this section.
- [ ] Partner A does not edit `app/concierge/**` or `lib/concierge/**`. Partner B does not edit `app/admin/raffle/**`.

Merge Issue 7, then Issue 8, then Issue 9, then Issue 10 to `main`. Issue 11 and Issue 12 start only after those four are on `main`.

### Issue 7 — Check-in ratings (**Strict TDD**)

- **Milestone:** Sprint 2
- **Owner:** Partner A owns `lib/validations/review.ts`, `app/actions/reviews.ts`, and their tests. Partner B owns `components/dossier/**` after the action tests are green. Same branch, sequential commits, not a worktree pair.
- **Branch:** `feat/issue-7-check-in-ratings`
- **Owns:** those paths plus the progress and stamp updates in `components/explore/**` required to show live stamp state
- **Does not edit:** `app/admin/**`, `app/concierge/**`, `lib/raffleEngine.ts`, `app/stamp/**`
- **Acceptance criteria:**
  - AC 5.1 — signed-out check-in starts Google OAuth with `302` and returns to that café.
  - AC 5.2 — each of `coffee_quality`, `ambiance`, and `workspace_friendliness` is an integer 1–5; `note` is 10–500 after trim; `<` and `>` are stripped. Failure is `400` with inline errors and an `n/500` counter.
  - AC 5.3 — success is `201`, stored on the active season, with stamp confirmation and an updated `X/Y STAMPS` counter and progress bar.
  - AC 5.4 — the first check-in at a café transitions storefront, pin, and card from grayscale to pastel in `500ms`, unless reduced motion is on.
  - AC 5.5 — another review of a stamped café is `201` and does not increase the unique-café count.
  - AC 5.6 / AC 6.5 — the stamp header pill shows the four raffle sentences, and sign-out returns `200` and `SIGNED OUT`.
- **Done when:** a `test:` commit fails on the Zod and `createReview` cases before the `feat:` commit. The drawer submits to the server action.

### Issue 8 — Season-filtered review archive

- **Milestone:** Sprint 2
- **Owner:** Partner B
- **Branch:** `feat/issue-8-review-archive`
- **Owns:** `app/stamp/**`, `components/archive/**`, `components/stamp/**` (passport stamp book), `lib/queries/reviews.ts`, `lib/mocks/stamp.ts` (test fixture)
- **Does not edit:** `app/actions/reviews.ts` create path (call `deleteReview` added in this issue's own `app/stamp/actions.ts` if the check-in file must stay untouched), `app/admin/**`, `app/concierge/**`
- **Acceptance criteria:**
  - AC 6.1 — passport stamp book above the archive; one Season `<select>` (`All seasons` plus each season and status); live `N results`.
  - AC 6.2 — newest first; café name or `(retired)`; season, date, note, tags, author or `(you)`, and `C/A/W` scores.
  - AC 6.3 — deleting one's own review returns `200` and recomputes stamps and eligibility.
  - AC 6.4 — deleting someone else's review returns `403`. Signed-out delete starts OAuth (`302`).
- **Done when:** the archive reads Supabase and the retired label comes from `cafes.deleted_at`, not a second copy of the café name.

### Issue 9 — Organizer season and cafe tools (**Strict TDD**)

- **Milestone:** Sprint 2
- **Owner:** Partner A owns `lib/validations/season.ts`, `lib/validations/cafe.ts`, `app/admin/actions/seasons.ts`, `app/admin/actions/cafes.ts`, `lib/admin/**` (organizer rules, Supabase store, request wiring), and tests. Partner B owns `app/admin/layout.tsx`, `app/admin/page.tsx`, `app/admin/cafes/**`, `components/admin/**`, and `lib/queries/admin.ts` (organizer reads: all seasons incl. `DRAFT`, a season's cafés incl. retired).
- **Branch:** `feat/issue-9-organizer-admin`
- **Does not edit:** `app/admin/raffle/**`, `lib/raffleEngine.ts`, `app/concierge/**`, `app/stamp/**`
- **Acceptance criteria:**
  - AC 1.1 — season and café mutations return `403` for a non-`ADMIN`.
  - AC 1.2–AC 1.8 — create-season modal, `400` for a name under 3 characters or a count that is not an integer ≥ 1, `201` as `DRAFT` with the default seed, `200` set-active that archives the previous active season, disabled buttons, mustard / slate / paper badges.
  - AC 2.1–AC 2.10 — map click fills coordinates to 4 decimal places, Zod `400`, `201` create, `200` update, custom tags, soft delete and restore, `(retired)` reviews preserved, stop order and the 4-color cycle, streetscape tab, organizer preview drawer with no check-in form.
- **Done when:** failing validation tests land in a `test:` commit before implementation. Activating a season is one transaction (ADR-2).

### Issue 10 — CI/CD pipeline and Playwright E2E

- **Milestone:** Sprint 2
- **Owner:** Partner A
- **Branch:** `feat/issue-10-ci`
- **Owns:** `.github/workflows/ci.yml`, the `typecheck`, `test`, `test:coverage`, and `test:e2e` scripts in `package.json`
- **Does not edit:** feature routes
- **Acceptance criteria:**
  - Pull requests run `npm run typecheck`, `npm run lint`, `npm run test`, and coverage. The workflow fails under 70% repo coverage.
  - Playwright covers the critical paths named in `CLAUDE.md`: OAuth `302`, stamp unlock, archive filter, admin `403`, raffle `409`. Specs that do not have UI yet are skipped with an explicit comment and enabled by Issue 11 and Issue 12.
  - `npm audit` runs in CI. `.env*` is not uploaded.
- **Done when:** a green run is linked from the PR. Vercel preview is confirmed for `main` without committing secrets.

### Parallel worktree pair

Create these only after Issue 7, Issue 8, Issue 9, and Issue 10 are on `origin/main`. These are the only two Sprint 2 issues that run side by side.

| | Issue 11 | Issue 12 |
| :--- | :--- | :--- |
| Issue | AI Route and Tasting Concierge | Organizer raffle audit dashboard |
| Owner | Partner B | Partner A |
| Owns | `app/concierge/**`, `lib/concierge/**`, plus the AC 7.5 handoff: `app/page.tsx` (route query parsing only) and `components/explore/**` (concierge banner only) | `app/admin/raffle/**` (page, UI, and Server Actions in this folder) |
| May add | `@anthropic-ai/sdk` in `package.json` on this branch only | nothing in `package.json` |
| Must not edit | `app/admin/**`, `lib/raffleEngine.ts`, `components/map/**` (pass a route query into the Sprint 1 overlay prop) | `app/concierge/**`, `lib/concierge/**`, `lib/raffleEngine.ts` (import it; do not change the algorithm) |

```bash
git fetch origin
git worktree add -b feat/issue-11-ai-concierge ../brewroute-concierge origin/main
git worktree add -b feat/issue-12-raffle-dashboard ../brewroute-raffle origin/main
```

Run the concierge dev server from `../brewroute-concierge` and the raffle dev server from `../brewroute-raffle` on a different port (`npm run dev -- --port 3001`). Remove the worktrees after both PRs merge:

```bash
git worktree remove ../brewroute-concierge
git worktree remove ../brewroute-raffle
```

#### Issue 11 — AI Route and Tasting Concierge

- **Milestone:** Sprint 2
- **Branch:** `feat/issue-11-ai-concierge`
- **Owns:** `app/concierge/**`, `lib/concierge/**`, `app/page.tsx` (route query parsing only), `components/explore/**` (concierge banner only). `app/page.tsx` does not read `?route=` and `ExploreView` has no banner on `main`, so AC 7.5 cannot land inside the concierge folders alone. Neither file is touched by Issue 12.
- **Acceptance criteria:**
  - AC 7.1 — prompt, mood chips (default `Quiet / Reading`), flavor chips (default `Fruity / floral`), time budget `60 | 90 | 120 | 180` (default `120`), mode `foot | bike`.
  - AC 7.2 — visible step log, in order: `getSeasonalCafes`, `searchCafeReviews`, `calculateRouteOrder`. Tools are read-only queries. Tag match falls back to all live cafés in the season.
  - AC 7.3 — score is `(avgRating ?? 3) + 1.2 * matchingNotes + 0.6 * tagOverlap`. Keep the top 4, then drop the lowest score until `travelMinutes + 20 * stops <= timeBudget`, always leaving one stop. Haversine × `1.25`. Foot `4.8 km/h`, bike `14 km/h`.
  - AC 7.4 — itinerary shows duration, kilometers, ordered stops, leg distances, and a cited note or rating.
  - AC 7.5 — **Show route on map** goes to `/?route=…`, clears tag filters, highlights stop 1, draws the dashed burgundy polyline (`stroke-dasharray="6 4"`), and shows a dismissible `Concierge route plotted` banner. Implement the handoff by the query param the Sprint 1 map already accepts.
- **Done when:** scoring and pruning are unit-tested in `lib/concierge/`. The model does not compute the order.

#### Issue 12 — Organizer raffle audit dashboard

- **Milestone:** Sprint 2
- **Branch:** `feat/issue-12-raffle-dashboard`
- **Acceptance criteria:**
  - AC 3.1 — eligibility is `COUNT(DISTINCT cafe_id) >= min_checkins`. The table shows total reviews, unique cafés (repeat visits noted), and `Winner`, `Eligible`, or `N short`.
  - AC 3.2 / AC 3.6 — after `raffle_drawn_at` is set, changes to `min_checkins`, `winner_count`, or `public_seed`, and a second run, return `409` and leave the published result in place.
  - AC 3.3 — preview uses `drawWinners` and writes nothing.
  - AC 3.5 — run returns `200` and stores `winners`, `pool_snapshot`, and `raffle_drawn_at`. Tickets render `BR-<SEASON>-00N`.
  - AC 3.7 — short-pool and empty-pool copy matches the user story.
  - AC 3.8 — verify shows `✓` or `✗` against the stored winners.
  - AC 1.1 — a non-`ADMIN` call returns `403`.
- **Done when:** Server Actions in `app/admin/raffle/actions.ts` call `lib/raffleEngine.ts` and the `409` paths are tested. The raffle page is the `1/2` seed-and-audit layout from `docs/Design.md`.

### Sprint 2 rituals

**Async standups** (three per partner)

Partner B (Stephanie) entries below are the Sprint 2 async log (2026-11-28 through 2026-12-15). Partner A (Ray) cells are left blank.

| Date | Partner A — yesterday / today / blocker | Partner B — yesterday / today / blocker |
| :--- | :--- | :--- |
| 2026-11-28 | | Yesterday: Reviewed PR #20 and PR #23 and closed Sprint 1.<br>Today: Weekend rest and Sprint 2 planning. No commits on 2026-11-28.<br>Blockers: None.<br>Claude Code: Reviewed docs/SPRINTS.md backlog and issue scopes. |
| 2026-11-29 | | Yesterday: Weekend rest and Sprint 2 planning from docs/SPRINTS.md.<br>Today: Merged PR #20 (`cd9b9b1`, Supabase DDL & RLS) and PR #23 (`b2381c3`, Clerk RBAC); aligned `/clear-review` v3 with SPRINTS.md (`78dbcee`) and tightened v4 allowed-tools (`c221fa9`).<br>Blockers: None.<br>Claude Code: Ran `/clear-review` v3 and v4 (`.claude/skills/clear-review/SKILL.md`) on PR #20 and PR #23 using the docs/SPRINTS.md C.L.E.A.R. gates. |
| 2026-11-30 | Done: Reviewed PR #19 (`/clear-review` skill) and requested changes.<br>Next: Issue #7 check-in backend.<br>Blockers: None.<br>Claude Code: Used the `/clear-review` C.L.E.A.R. checklist on the skill PR itself. | Yesterday: none<br>Today: PR #24 (feat/root-clerk-and-guardrails); PR #25 (feat/supabase-client) & Cloud Supabase <br>Blockers: None<br>Claude Code: Opened PR #24 (root ClerkProvider, `PostToolUse`/`Stop` hooks in `f2dc8de` and `232fc84`, `security-reviewer` in `ea99de5`, Playwright MCP `.mcp.json`) and PR #25 (Clerk Supabase clients, Vitest red-green `adf8242` → `85c9c48`). |
| 2026-12-01 | Done: Issue #7 backend, strict TDD — failing review, `createReview` and `ensure_current_user` tests (`a8f3bf5`, `d02781a`), then the Zod schema, `createReview` action and first-use user provisioning (`d421f90`, `456b526`); opened PR #27. Reviewed and approved PRs #19, #24 and #25 after requested changes.<br>Next: Issue #9 organizer actions.<br>Blockers: None.<br>Claude Code: Red → green TDD commits for every AC; `/clear-review`-format reviews on PR #25. | Yesterday: PR #24 (feat/root-clerk-and-guardrails); PR #25 (feat/supabase-client) & Cloud Supabase <br>Today: issue 7<br>Blockers: None<br>Claude Code: In `f8a772c`, added the `.claude/.red-phase` TDD escape hatch in `stop-quality-gate.sh` and stripped Bash from `security-reviewer` (Read, Grep, Glob only); merged PR #24 (`1b4a9c4`). Started Issue #7 Explorer check-in with Vitest red-green tests (`c42da88` → `d70d53c`). |
| 2026-12-02 | | Yesterday:  issue 7<br>Today: issue 7 frontend part<br>Blockers: None<br>Claude Code: Continued Explorer UI (Issue #7) with Vitest red-green tests for raffle status and sign-out (`eeff85e` → `cd6d368`, AC 5.6 and AC 6.5) under the `Stop` test gate. |
| 2026-12-03 | | Yesterday:  issue 7 frontend part<br>Today: finish issue 8 and start work on issue 9 and 11<br>Blockers: None<br>Claude Code: Built the Stamp Passport (Issue #8) with Vitest red-green tests (`97fc839` → `8e69ad7`) and started Organizer tools (Issue #9) and AI Concierge (Issue #11). |
| 2026-12-04 | Done: Issue #9 Partner A half, strict TDD — failing validation and action tests (`1f547f4`, `b42542c`), then season/café Zod schemas, seed and organizer actions (`84277fc`, `729b134`); fixed security-review findings (`8efaf2d` → `62a599c`). PR #27 merged; approved PR #28.<br>Next: Issue #10 CI and Issue #12 raffle desk.<br>Blockers: None.<br>Claude Code: Turned security-review findings L1, L2 and I2 into failing tests (`8efaf2d`) before fixing them. | Yesterday:  finish issue 8 and start work on issue 9 and 11<br>Today:  finish issue 9 and issue 11<br>Blockers: None<br>Claude Code: Finished Organizer STREETSCAPE and CAFÉS UI (Issue #9, `f174688` → `820892f`) and the AI Concierge route engine, planner, and EXPLORE handoff (Issue #11, `6025b2d` → `79ae397`) with Vitest red-green tests; security-review fixes `dad72f0` → `fbba68c`. Merged PR #27 (`0023a2e`). |
| 2026-12-05 | | Yesterday: finish issue 9 and issue 11<br>Today: Finalized PR #30 (Issue #11): narration cap, drop truncated replies, and a single server-only ANTHROPIC_API_KEY (`5f0b50d` → `e30e97e`, `bd9c0cc`, `2b473a9`) and opened the PR.<br>Blockers: `security-reviewer` audit on PR #30 found no per-user rate limit on `planRouteAction`.<br>Claude Code: Ran `security-reviewer` (`.claude/agents/security-reviewer.md`) on the concierge diff; it uncovered the missing rate limit later filed as Issue #31. Red-green tests in `5f0b50d`. |
| 2026-12-06 | | Yesterday: Opened PR #30 and logged the missing `planRouteAction` rate limit.<br>Today: Weekend rest while PR #30 waits on review. No commits on 2026-12-06.<br>Blockers: PR #30 still open; 429 rate limit not implemented yet.<br>Claude Code: Reviewed docs/SPRINTS.md backlog and issue scopes for the concierge follow-up. |
| 2026-12-07 | | Yesterday: Weekend rest; PR #30 still in review.<br>Today: Held the concierge branch for review and scoped Issue #31 (429 on `planRouteAction`) to land after PR #30 merges. No commits on 2026-12-07.<br>Blockers: Waiting on PR #30 review.<br>Claude Code: Checked PR #30 against the `/clear-review` C.L.E.A.R. gates in docs/SPRINTS.md. |
| 2026-12-08 | Done: Approved PR #30 (concierge) after its four review fixes landed, and merged it (`642f647`).<br>Next: Issue #10 CI and Issue #12 raffle dashboard in the worktree pair.<br>Blockers: None.<br>Claude Code: Re-verified each fix from my earlier review before approving. | Yesterday: Scoped Issue #31 for the missing per-user rate limit.<br>Today: PR #30 merged by Ray (`642f647`) — deterministic route planner plus Claude narrator and EXPLORE handoff (Issue #11).<br>Blockers: Rate limit still missing; the `security-reviewer` finding stays open as Issue #31.<br>Claude Code: Confirmed the `security-reviewer` finding (no 429 before tools or the narrator) on the merged PR #30 diff. |
| 2026-12-09 | | Yesterday: PR #30 merged; Issue #31 rate limit still open.<br>Today: Planned Issue #31 red-green tests plus Explorer follow-ups #32 and #34 from docs/SPRINTS.md. No commits on 2026-12-09.<br>Blockers: None.<br>Claude Code: Reviewed docs/SPRINTS.md backlog and issue scopes for #31, #32, and #34. |
| 2026-12-10 | | Yesterday: Planned Issues #31, #32, and #34.<br>Today: Sprint planning for the Masthead ORGANIZER VIEW link (Issue #32) and the editorial vector basemap (Issue #34). No commits on 2026-12-10.<br>Blockers: None.<br>Claude Code: Reviewed docs/SPRINTS.md backlog and issue scopes. |
| 2026-12-11 | Done: Issue #10 — CI workflow, coverage gate and npm audit allowlist (`4115210`), pgTAP and @public E2E on a local Supabase stack (`6a9d1d2`); opened PR #36. Issue #12 — failing raffle tests, then eligibility, preview, run, verify and config lock (`d2b8330` → `cad23eb`); opened PR #37. Issue #31 DB part: `consume_rate_limit` (`06fb353`, pgTAP `5a1e71b`). Approved PRs #33 and #35.<br>Next: Address review on PRs #36 and #37.<br>Blockers: Signed-in E2E needs Clerk test credentials (later Issue #40).<br>Claude Code: Separate git worktrees per issue; pgTAP ran in GitHub Actions since Docker is unavailable locally. | Yesterday: Planned Issues #32 and #34 from docs/SPRINTS.md.<br>Today: Shipped Issue #32 Masthead ORGANIZER VIEW (PR #33, `e68cd97` → `81aa731`, merged `4b7e6e1`) and Issue #34 editorial vector basemap plus runtime fallback (PR #35, `2afb637` → `8540efe`, `19f2d8e` → `72cf560`, merged `9adfb87`).<br>Blockers: None.<br>Claude Code: Vitest red-green tests and `PostToolUse` Prettier (`82461ba`). Ray opened PR #36 (CI, Playwright, npm audit) for `/clear-review` v4. |
| 2026-12-12 | | Yesterday: Merged PR #33 and PR #35.<br>Today: Issue #31 — failing rate-limit tests `af575ed`, then `planRouteAction` 429 via `consume_rate_limit` in `cfc636f`, and architecture note `091c980`. Opened PR #39.<br>Blockers: None. `.claude/.red-phase` let the red commit pass the Stop hook.<br>Claude Code: Strict red-green TDD (`af575ed` → `cfc636f`) using `.claude/.red-phase` so `stop-quality-gate.sh` skipped `npm test` until the green commit. |
| 2026-12-13 | Done: PR #37 — optimistic concurrency on finalize (`c934278` → `03a29f1`) and a confirm step before Run plus unsaved-config guard (`ef3b1ec` → `b947ce3`). PR #36 — sign-in opt-in guard (`0ce7e39` → `ef69bcc`) and merged main in. Approved PR #39.<br>Next: Xiaojing's review of PR #36.<br>Blockers: PR #37 waits on PR #36 merging.<br>Claude Code: Trial-merged #37 into #36 locally and ran all gates before pushing. | Yesterday: Implemented the per-user 429 path (`af575ed` → `cfc636f`) and opened PR #39.<br>Today: Merged PR #39 (`5dde056`) — `planRouteAction` 429 handling and the ConciergeView alert (Issue #31).<br>Blockers: None.<br>Claude Code: `/clear-review` v4 on PR #39 before merge, and started the same checklist on Ray's PR #36 (CI/Playwright). |
| 2026-12-14 | Done: Fixed the audit gate to fail closed (`aa18415` failing → `9e0a861`, 22 tests). Opened PR #44 (Gitleaks + advisory AI review, Issue #42) and PR #45 (README and Mermaid architecture diagram, Issue #43). Drafted the backend demo script.<br>Next: Merge main into PR #37 once #36 lands; Vercel (#38).<br>Blockers: PR #36 had changes requested; Vercel needs repo access from the owner.<br>Claude Code: Verified the Gitleaks release checksum and ran a full-history scan before pinning it in CI. | Yesterday: Merged PR #39 (Issue #31 rate limit and UI alert).<br>Today: Drafted the technical blog post and individual reflection, and ran a local walkthrough of Explore, Stamp, Organizer, and Concierge (including the 429 alert). No commits on 2026-12-14.<br>Blockers: None.<br>Claude Code: Local walkthrough verification of the merged concierge and Explorer flows; continued `/clear-review` v4 on Ray's PR #36. |
| 2026-12-15 | Done: PR #36 merged (`3b1f9ed`). Merged main into PR #37 (`724aec2`, no conflicts) and reran all gates. Installed and signed in to the Vercel CLI.<br>Next: PR #37 review; Vercel deployment for #38; record the backend demo.<br>Blockers: Vercel GitHub access to `StephaniePhenex/brewroute`.<br>Claude Code: Ran the full gate script in an isolated worktree on the merge commit. | Yesterday: Technical blog post, individual reflection, and local walkthrough.<br>Today: Merged Ray's PR #36 (`3b1f9ed`, GitHub Actions, npm audit, Playwright). Cross-reviewed open PR #44 (Gitleaks secret scan, Issue #42) and PR #45 (README architecture diagram, Issue #43). Finished the blog, reflection, and walkthrough.<br>Blockers: None. PR #44 and PR #45 remain open for Ray.<br>Claude Code: `/clear-review` v4 (`.claude/skills/clear-review/SKILL.md`, tightened in `c221fa9`) on PR #36, PR #44, and PR #45. |

**Retrospective**

- Did the worktrees touch the same file?
- Which AC still fails on `main`?
- What should the next milestone cover (seed data, production auth provider, coverage gaps)?

## Issue index

| Issue | Milestone | Owner | Branch | Strict TDD |
| :--- | :--- | :--- | :--- | :--- |
| Issue 1 | Sprint 1 | A | `feat/issue-1-supabase-ddl-rls` | No |
| Issue 2 | Sprint 1 | A | `feat/issue-2-auth-rbac-middleware` | No |
| Issue 3 | Sprint 1 | A | `feat/issue-3-raffle-engine` | Yes |
| Issue 4 | Sprint 1 | B | `feat/issue-4-design-tokens-fonts` | No |
| Issue 5 | Sprint 1 | B | `feat/issue-5-storefront-svgs` | No |
| Issue 6 | Sprint 1 | B | `feat/issue-6-explore-map-shell` | No |
| Issue 7 | Sprint 2 | A, then B | `feat/issue-7-check-in-ratings` | Yes |
| Issue 8 | Sprint 2 | B | `feat/issue-8-review-archive` | No |
| Issue 9 | Sprint 2 | A, then B | `feat/issue-9-organizer-admin` | Yes |
| Issue 10 | Sprint 2 | A | `feat/issue-10-ci` | No |
| Issue 11 | Sprint 2 | B | `feat/issue-11-ai-concierge` | No |
| Issue 12 | Sprint 2 | A | `feat/issue-12-raffle-dashboard` | No |

Issue 11 and Issue 12 are the only `git worktree` pair. They start after Issue 7, Issue 8, Issue 9, and Issue 10 are merged to `main`.
