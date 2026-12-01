# CLAUDE.md — BrewRoute Project Constitution

## 1. Project Context & Tech Stack

- **Overview:** BrewRoute is a seasonal café crawl, interactive map, tasting archive, and transparent raffle platform featuring a sunlit Wes Anderson streetscape aesthetic and a Color-as-Reward check-in mechanic.
- **Stack:** Next.js 15 (App Router), TypeScript (`strict: true`), Tailwind CSS, PostgreSQL (Supabase), Clerk (Google OAuth + RBAC), Leaflet (`react-leaflet`), Claude Agent SDK (`@anthropic-ai/sdk`), Vitest, Playwright, Vercel.
- **Modular Documentation (`@imports`):**
  - Product Context & Personas: @docs/prd.md
  - User Stories & API Contracts: @docs/user_stories.md
  - Visual Design Tokens & Motion Rules: @docs/Design.md
  - System Architecture & DB Schema: @docs/ARCHITECTURE.md
  - Sprint Plan, File Ownership & PR Template: @docs/SPRINTS.md
- **Claude Code Extensibility Index:**
  - Skills: `.claude/skills/` (`/clear-review`, `/pr-description`)
    - `/clear-review <pr-number>`: Read-only C.L.E.A.R. review of a PR. It builds a requirement checklist from the linked Issue and `docs/user_stories.md` ACs, audits the diff against the `docs/SPRINTS.md` C.L.E.A.R. gates, checks TDD commit order, and runs typecheck/lint/Prettier/coverage. It never posts to GitHub unless you explicitly ask.
    - `/pr-description`: Drafts a PR title and body for the current branch from its linked Issue ACs, `docs/SPRINTS.md` file boundaries, commit history, and quality-gate results, ending with the exact C.L.E.A.R. and AI Disclosure template from `docs/SPRINTS.md`. It only runs `gh pr create` after you confirm.
  - Sub-Agents: `.claude/agents/` (`security-reviewer`, `test-writer`)
  - Hooks & Permissions: `.claude/settings.json` — `PostToolUse` (`Edit|Write`) runs Prettier on edited `.ts`/`.tsx`/`.md` and `tsc --noEmit` on `.ts`/`.tsx`; `Stop` runs `npm run lint` and `npm test` (skipped when `stop_hook_active` or when `.claude/.red-phase` exists). Scripts live in `.claude/hooks/`.
    - The `.sh` hooks need Bash (Git Bash on Windows); they won't run on PowerShell-only machines.
    - If `.next/` holds stale build types from before `app/sign-in/layout.tsx` was deleted, `tsc --noEmit` fails on `.next/types/validator.ts`. Delete `.next` or rebuild.
  - MCP Servers: `.mcp.json` (Playwright via `npx -y @playwright/mcp@0.0.85`, pinned per A06; artifacts in git-ignored `.playwright-mcp/`)

## 2. Architecture Decisions (ADRs)

- **ADR-1 Server-First Data & Auth:** Use Next.js Server Components for reads and Server Actions / Route Handlers for mutations. Enforce RBAC (`ADMIN` vs. `USER`) server-side on every `/admin/*` route and mutation (`403 Forbidden` on unauthorized calls; `302` redirect on unauthenticated check-ins).
- **ADR-2 Single Active Season Invariant:** Exactly one season may hold `status = 'ACTIVE'`. Activating a season runs inside a transaction that transitions all other `ACTIVE` seasons to `ARCHIVED`.
- **ADR-3 Soft-Delete Cafés:** Removing a café sets `cafes.deleted_at` (never hard `DELETE`) so historical reviews remain intact in the archive labeled `(retired)`.
- **ADR-4 Deterministic & Auditable Raffle:** Count unique cafés reviewed per user per season (`unique_cafes >= min_checkins`). Sort eligible user IDs lexicographically, shuffle via Fisher-Yates driven by `mulberry32` seeded from `public_seed`, persist `pool_snapshot` and `raffle_drawn_at`, and block re-draws with `409 Conflict`.
- **ADR-5 Color-as-Reward Sync:** Stamped cafés unlock pastel tones across storefront, map pin, and passport card; unstamped cafés render in muted grayscale (`#EAE7E1`).

## 3. Coding Conventions & Commands

- **Commands:** `npm run dev` | `npm run lint` | `npm run typecheck` (`tsc --noEmit`) | `npm run test` | `npm run test:coverage` | `npm run test:e2e` | `npm audit`
- **Directory & Naming:** App Router route groups (`(public)`, `(explorer)`, `admin/`). UI components in `PascalCase.tsx`; pure domain logic (raffle engine, Haversine route sorter, Zod schemas) in `lib/*.ts` in `camelCase.ts`.
- **Styling & Fonts:** Map `@docs/Design.md` tokens into Tailwind config; load all 5 fonts via `next/font/google` (never runtime `@import`).

## 4. Testing Strategy, Git & Context Workflow

- **4-Phase Workflow (`Explore → Plan → Implement → Commit`):** Always explore existing files with `Glob`/`Grep`/`Read` and enter **Plan Mode** (`Shift+Tab`) before editing code.
- **Strict TDD (`Red → Green → Refactor`):**
  1. **RED (`test:`):** Commit failing Vitest unit/integration tests mapped to `AC X.Y` in `@docs/user_stories.md` BEFORE writing implementation code (pure `lib/` logic ≥ 90% coverage; repo-wide ≥ 70%). The `Stop` hook fails on red tests, so either `touch .claude/.red-phase` (git-ignored; delete it before GREEN) or let the second stop pass via `stop_hook_active` after the `test:` commit.
  2. **GREEN (`feat:` / `fix:`):** Implement minimal code to pass tests.
  3. **REFACTOR (`refactor:`):** Clean up while keeping tests green.
  4. **E2E (`test:e2e`):** Verify critical journeys (OAuth redirect, stamp unlock, archive filter, admin `403`, raffle `409`) via Playwright.
- **Branching, PR Reviews & AI Disclosure:** Never commit/push directly to `main`. Use feature branches (`feat/issue-<id>-<slug>`) or `git worktree` for parallel tasks. Every PR must apply the **C.L.E.A.R.** review framework and include an **AI Disclosure block** (`% AI-generated`, `Tools/Models used`, `Human verification applied`).
- **Context & Memory Hygiene:** Run `/clear` between unrelated features, `/compact` when context grows large, and `claude --continue` to resume sessions. Persist architectural learnings in project auto-memory (`MEMORY.md`).

## 5. Security & OWASP Top 10 Guardrails (Do's & Don'ts)

### DO (Mandatory Practices)

- **A01 Broken Access Control:** Enforce server-side session & role checks inside every `/admin/*` middleware, Server Action, and Route Handler; enforce ownership checks on review deletion (`403 Forbidden`).
- **A03 Injection & XSS:** Use parameterized Supabase/ORM queries exclusively; validate all inputs/params with `Zod` schemas in `lib/validations/` and sanitize text (`<`, `>`).
- **A02/A05 Secrets & Security Config:** Keep secrets in `.env.local` (never committed; protected by Gitleaks + `.claude/settings.json` deny rules) and run `npm audit` in CI.
- **A10 SSRF & External Links:** Restrict Claude Agent SDK tools (`getSeasonalCafes`, `searchCafeReviews`, `calculateRouteOrder`) to read-only internal DB queries; render external Maps links with `rel="noopener noreferrer"`.
- **Frontend Fidelity & Quality Gate:** Unify `#3B2621` ink borders, `#F5EFE6` cream fills, hard-offset shadows (`0` blur), rounded corners, and sepia-styled CartoDB Positron Leaflet tiles. Run `npm run typecheck && npm run lint && npm run test` before every commit/PR.

### DON'T (Strict Prohibitions)

- **No Client-Only Security:** Never rely solely on hiding UI buttons for `ADMIN` protection or review ownership.
- **No Destructive Data Ops:** Never hard-delete `cafes` rows and never allow raffle re-draws once `raffle_drawn_at` is set (`409 Conflict`).
- **No Prototype Copy-Paste:** Never paste single-file Claude Artifact code into production components or use runtime `@import` fonts.
- **No Unverified Code:** Never push directly to `main`, never commit `.env*` secrets, never use TypeScript `any`, and never use blurred drop shadows (`shadow-sm/md/lg`) or sharp `90deg` corners.

## 6. OWASP Top 10 Security Checklist

Run through this list (or delegate to the `security-reviewer` sub-agent) before opening any PR that touches auth, actions, routes, migrations, or user input.

- [ ] **A01 Broken Access Control:** Middleware gates `/stamp`, `/concierge`, `/admin/*` (`302` / `403`). Every Server Action and Route Handler re-checks the Clerk session and role. Review deletes check ownership. Supabase RLS is enabled on every table.
- [ ] **A02 Cryptographic Failures:** No secrets in code or client bundles. Only non-secret `NEXT_PUBLIC_*` vars reach the browser. Service-role keys stay server-only.
- [ ] **A03 Injection:** Zod validates every input before any query. Queries are parameterized (Supabase client / RPC). Text strips `<` and `>`. No `dangerouslySetInnerHTML` with user content.
- [ ] **A04 Insecure Design:** Single-`ACTIVE`-season, soft-delete, and raffle-lock (`409`) invariants are enforced in the database and in the action, not only in UI.
- [ ] **A05 Security Misconfiguration:** `.env*` is git-ignored (except `.env.example` with names only). Clerk allows Google OAuth only. No debug endpoints or verbose errors in production.
- [ ] **A06 Vulnerable Components:** `npm audit` is clean of high/critical issues. New dependencies are justified in the PR.
- [ ] **A07 Identification & Authentication Failures:** Identity and role come from Clerk server claims (`auth()`), never from client state, cookies, query params, or request bodies. `redirect_url` is same-origin only.
- [ ] **A08 Software & Data Integrity Failures:** Raffle results come from the deterministic `mulberry32` + Fisher–Yates engine and can be re-verified from `pool_snapshot`. CI runs typecheck, lint, and tests on every PR (Issue #10).
- [ ] **A09 Logging & Monitoring Failures:** Auth denials (`403`) and raffle runs are logged server-side without secrets or PII.
- [ ] **A10 Server-Side Request Forgery:** Concierge tools are read-only internal DB queries. The server never fetches user-supplied URLs. External Maps links use `rel="noopener noreferrer"`.
