# BrewRoute

BrewRoute is a seasonal café crawl: an interactive map, a tasting archive and a transparent end-of-season raffle. Explorers check in at cafés, and each stamp turns that café from grayscale into its pastel colour (Color-as-Reward). Organizers curate seasons and cafés and draw raffle winners with a public, re-verifiable seed. An AI concierge plans a walking or cycling route from community tasting notes.

| Link                  | Status                                                                                                                |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| Repository            | https://github.com/StephaniePhenex/brewroute                                                                          |
| Production deployment | https://brewroute.vercel.app                                                                                          |
| Demo video            | https://youtu.be/_RxBF4lJmEc                                                                                          |
| Blog post             | [Commit the failing test first](https://dev.to/stephanie_an_2b942840e779/commit-the-failing-test-first-4cmd) (DEV.to) |

Product and design docs: [`docs/prd.md`](docs/prd.md), [`docs/user_stories.md`](docs/user_stories.md) (acceptance criteria), [`docs/Design.md`](docs/Design.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (schema, RLS, action contracts) and [`docs/SPRINTS.md`](docs/SPRINTS.md) (sprint plan, file ownership, PR rules). Contributor rules for people and AI agents: [`CLAUDE.md`](CLAUDE.md).

## Features

| Area                             | Route                    | Who       | What                                                                                                                          |
| :------------------------------- | :----------------------- | :-------- | :---------------------------------------------------------------------------------------------------------------------------- |
| EXPLORE                          | `/`                      | Everyone  | Streetscape, Leaflet map and passport cards for the active season, kept in sync; café dossier with ratings and tasting notes. |
| STAMP                            | `/stamp`                 | Signed in | Coffee passport, raffle status, and the season-filtered community review archive (delete your own reviews).                   |
| Check-in                         | café drawer              | Signed in | Rate coffee, ambiance and workspace (1–5) with a 10–500 character note; the first check-in unlocks the café's colours.        |
| CONCIERGE                        | `/concierge`             | Signed in | Mood, flavour, time budget and travel mode in; an ordered route with cited notes out. Rate-limited per user.                  |
| Organizer: streetscape and cafés | `/admin`, `/admin/cafes` | ADMIN     | Create and activate seasons (exactly one active), add, edit, retire and restore cafés on the map.                             |
| Organizer: raffle                | `/admin/raffle`          | ADMIN     | Preview, run (once) and verify a deterministic draw.                                                                          |

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser"]
    UI["Next.js UI<br/>(React Server + Client Components,<br/>Leaflet map)"]
  end

  subgraph Vercel["Vercel (brewroute.vercel.app)"]
    MW["middleware.ts<br/>Clerk session, 302 / 403 route gate"]
    RSC["Server Components<br/>(reads)"]
    SA["Server Actions<br/>Zod, then session and role, then SQL"]
    CON["Concierge planner<br/>lib/concierge: scoring, pruning,<br/>Haversine route order"]
    RAF["Raffle engine<br/>lib/raffleEngine.ts:<br/>mulberry32 + Fisher–Yates"]
  end

  CLERK["Clerk<br/>Google OAuth, session JWT"]
  subgraph SB["Supabase"]
    PG[("PostgreSQL<br/>RLS on every table")]
    RPC["RPCs: ensure_current_user,<br/>activate_season, consume_rate_limit"]
  end
  CLAUDE["Claude API<br/>(optional route narration)"]
  REPO["GitHub repository<br/>pull requests, main"]
  GHA["GitHub Actions<br/>typecheck, lint, tests, audit,<br/>pgTAP, Playwright, Gitleaks"]

  UI -->|"page requests"| MW
  MW --> RSC
  UI -->|"form submits"| SA
  MW <-->|"verify session"| CLERK
  UI <-->|"sign in with Google"| CLERK
  RSC -->|"user's Clerk JWT"| PG
  RSC -->|"ensure_current_user"| RPC
  SA -->|"user's Clerk JWT"| RPC
  RPC --> PG
  SA --> CON
  CON -->|"read-only tools"| PG
  CON -.->|"narrate only"| CLAUDE
  SA -->|"pure computation"| RAF
  SA -->|"service role: raffle results only"| PG
  GHA -.->|"checks every PR"| REPO
```

- **Auth:** Clerk issues the session token. Supabase trusts it as a third-party JWT, so every query runs as that user under RLS. The service-role key is used only on the server, to write raffle results.
- **Authorization:** the middleware is the first gate. Every Server Action checks the session and role again, and RLS plus `SECURITY DEFINER` RPCs that read `users.role` from the database check a third time.
- **Concierge:** scoring, pruning and stop order are TypeScript. The model only writes the narration, and planning works without `ANTHROPIC_API_KEY`.
- Full schema, RLS table and action contracts: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Prerequisites

| Tool            | Version              | Needed for                                                               |
| :-------------- | :------------------- | :----------------------------------------------------------------------- |
| Node.js         | 22 LTS (CI uses 22)  | everything                                                               |
| npm             | bundled with Node    | everything                                                               |
| Git             | any recent           | everything; Git Bash also runs the Claude Code hooks in `.claude/hooks/` |
| Docker Desktop  | running              | local Supabase, pgTAP and the E2E tests                                  |
| A Clerk account | development instance | signing in locally                                                       |

The Supabase CLI is pinned to **3.5.0** and runs through `npx`, so you don't need a global install.

## Local setup (Windows PowerShell)

```powershell
git clone https://github.com/StephaniePhenex/brewroute.git
cd brewroute
npm ci
Copy-Item .env.example .env.local
```

Fill in `.env.local`. It is git-ignored; never commit it. Names only here, never values:

| Variable                            | Required                 | Where it comes from                                                  | Notes                                                                                                                                                                |
| :---------------------------------- | :----------------------- | :------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes                      | Clerk dashboard → API keys (development instance)                    | Public.                                                                                                                                                              |
| `CLERK_SECRET_KEY`                  | Yes                      | Clerk dashboard → API keys                                           | **Secret.** Server only.                                                                                                                                             |
| `NEXT_PUBLIC_SUPABASE_URL`          | Yes                      | `npx supabase@3.5.0 status` (local) or the Supabase project settings | Public.                                                                                                                                                              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`     | Yes                      | same as above                                                        | Public; RLS protects the data.                                                                                                                                       |
| `SUPABASE_SERVICE_ROLE_KEY`         | For the raffle run only  | same as above                                                        | **Secret.** Server only; never `NEXT_PUBLIC_`.                                                                                                                       |
| `ANTHROPIC_API_KEY`                 | No                       | Anthropic Console                                                    | **Secret.** Without it the concierge still plans routes, without narration.                                                                                          |
| `NEXT_PUBLIC_CARTO_BASEMAPS_KEY`    | Yes, for clean map tiles | https://carto.com/basemaps/apikey/                                   | CARTO basemaps show an "API KEY REQUIRED" watermark without it. It is sent from the browser, so it is a public value, not a secret. Add it to Vercel and CI as well. |

Then start the database and the app:

```powershell
npx supabase@3.5.0 start      # local Postgres, Auth and Studio in Docker; applies migrations
npx supabase@3.5.0 db reset   # re-applies supabase/migrations and supabase/seed.sql
npm run dev                   # http://localhost:3000
```

**Clerk and Supabase must trust each other.** `supabase/config.toml` trusts one Clerk development instance under `[auth.third_party.clerk]`. Your Clerk keys must come from that instance. If you use your own, change the domain there. Clerk's Supabase integration adds `role: "authenticated"` to the session token. For an organizer account, set Clerk `public_metadata.role = "ADMIN"` **and** `users.role = 'ADMIN'` in the database: the middleware reads the first, RLS reads the second ([`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) §1).

## Tests and quality gates

Run these before every commit or PR (CLAUDE.md §5):

```powershell
npm run typecheck
npm run lint
npm run format:check
npm run test              # Vitest
npm run test:coverage     # fails under 70% repo-wide or 90% for lib/**
npm run build
```

| Suite                                         | Command                                                              | Needs                                                                                                                                                                                           |
| :-------------------------------------------- | :------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and integration (Vitest)                 | `npm run test`                                                       | nothing                                                                                                                                                                                         |
| Database (pgTAP): RLS, grants, triggers, RPCs | `npx supabase@3.5.0 test db`                                         | Docker, a running local stack                                                                                                                                                                   |
| Database lint                                 | `npx supabase@3.5.0 db lint --level error --fail-on error`           | Docker                                                                                                                                                                                          |
| Regenerate DB types                           | `npm run db:types`                                                   | Docker; writes `lib/supabase/database.types.ts`                                                                                                                                                 |
| E2E (Playwright), public tier                 | `npm run test:e2e -- --grep "@public"`                               | Docker. See `e2e/README.md`                                                                                                                                                                     |
| E2E, signed-in tier                           | `npm run test:e2e`                                                   | Clerk test users and env vars (`E2E_SIGNED_IN=1`, `E2E_USER_EMAIL`, optional `E2E_ADMIN_EMAIL`, Clerk keys): see `e2e/README.md`; [#40](https://github.com/StephaniePhenex/brewroute/issues/40) |
| Dependency audit                              | `npm audit --omit=dev --json \| node .github/scripts/audit-gate.mjs` | nothing; mirrors the CI audit job                                                                                                                                                               |

## Continuous integration

GitHub Actions run on every pull request and on pushes to `main`. The CI pipeline came with [PR #36](https://github.com/StephaniePhenex/brewroute/pull/36) and secret scanning with [PR #44](https://github.com/StephaniePhenex/brewroute/pull/44), both merged into `main`.

| Check                                                                      | Blocks merge?                      |
| :------------------------------------------------------------------------- | :--------------------------------- |
| Typecheck, lint, format, tests + coverage, build                           | Yes                                |
| npm audit (production, with a dated allowlist; fails closed on npm errors) | Yes                                |
| Database tests (pgTAP) on a throwaway local Supabase                       | Yes                                |
| Playwright E2E, public journeys                                            | Yes                                |
| Gitleaks secret scan                                                       | Yes                                |
| Playwright E2E, signed-in journeys                                         | Opt-in, #40                        |
| Claude review                                                              | Never; advisory and off by default |

`.github/CHECKS.md` has the full policy and the maintainer settings. Marking checks as required is a repository setting.

## Deployment (Vercel)

Production runs at https://brewroute.vercel.app. To set up a deployment, a maintainer follows [#38](https://github.com/StephaniePhenex/brewroute/issues/38):

1. Import `StephaniePhenex/brewroute` in Vercel through the Vercel GitHub app. The framework preset is Next.js, with the default build command.
2. Add the variables from the table above in **Vercel → Settings → Environment Variables**:
   - **Production** gets the Clerk **production** instance and the production Supabase project.
   - **Preview** must not use production credentials.
3. Apply the migrations to the production Supabase project with the Supabase CLI, from a maintainer's machine. CI never touches a hosted database.
4. Add the production domain to Clerk (allowed origins and redirect URLs) and enable Google there.
5. Smoke-test: `/` returns `200`. Signed out, `/stamp`, `/concierge` and `/admin` return `302` to `/sign-in?redirect_url=…`. Google sign-in returns to the page you started on.

## Troubleshooting

| Symptom                                                                                            | Fix                                                                                                                                        |
| :------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `next build` fails with "next/font/google queries have exactly one entry" or a font download error | Google Fonts was unreachable. Retry; nothing in the code changed.                                                                          |
| `tsc --noEmit` fails in `.next/types/validator.ts`                                                 | Stale build types. Delete `.next` (`Remove-Item -Recurse -Force .next`) or rebuild.                                                        |
| Map tiles say "API KEY REQUIRED"                                                                   | Set `NEXT_PUBLIC_CARTO_BASEMAPS_KEY`.                                                                                                      |
| Signed in, but every query returns nothing or `42501`                                              | The Clerk instance doesn't match `[auth.third_party.clerk]` in `supabase/config.toml`, or the Supabase integration isn't enabled in Clerk. |
| `/admin` returns `403` for an organizer                                                            | Clerk `public_metadata.role` isn't `"ADMIN"`. If pages load but saves fail, `users.role` isn't `'ADMIN'` in the database.                  |
| `npx supabase … start` fails                                                                       | Start Docker Desktop first.                                                                                                                |
| Claude Code hooks don't run                                                                        | They are `.sh` scripts and need Git Bash on Windows.                                                                                       |

## Contributing

1. Pick or open an issue. Work on a branch named `feat/issue-<id>-<slug>`; use `git worktree` for parallel work. Never push to `main`.
2. **Strict TDD:** first a failing `test:` commit mapped to `AC X.Y`, then `feat:` or `fix:` to make it pass, then `refactor:`.
3. Stay inside the files your issue owns (`docs/SPRINTS.md`).
4. Run the gates above. Open a PR that ends with the **C.L.E.A.R.** review and the **AI Disclosure** block from `docs/SPRINTS.md`. A teammate's approval is required to merge.
5. Never commit `.env*` files or secrets, never use `any`, and never trust a role from the client. The OWASP checklist is in `CLAUDE.md` §6.
