---
name: clear-review
description: "Review a GitHub Pull Request against its linked Issue acceptance criteria, BrewRoute security/architecture guardrails, and TDD commit history using the C.L.E.A.R. framework. Usage: /clear-review <pr-number>"
argument-hint: "<pr-number>"
allowed-tools: Bash(gh pr view *), Bash(gh pr diff *), Bash(gh pr checks *), Bash(gh issue view *), Bash(git status), Bash(git rev-parse *), Read, Grep, Glob
---

# /clear-review — C.L.E.A.R. Pull Request Review

Review PR **#$ARGUMENTS** against its original GitHub Issue, `docs/user_stories.md` acceptance criteria, and the BrewRoute guardrails in `CLAUDE.md`.

> **Read-only guardrail:** NEVER post comments, submit `gh pr review`, approve, merge, close, label, or edit the PR or Issue on GitHub unless the user explicitly instructs you to post it in this conversation. Produce the review in the terminal only. Do not edit files, commit, or push.

> **Source of truth:** The C.L.E.A.R. dimensions below follow the gate table in `docs/SPRINTS.md` (Correctness / Layering / Evidence / Access / Readability). Re-read that table before every review. If `SKILL.md` and `docs/SPRINTS.md` disagree, `docs/SPRINTS.md` wins.

If `$ARGUMENTS` is empty or not a number, stop and ask for the PR number.

---

## Step 1 — Extract Original Issue Requirements First

Do this **before** looking at code quality.

1. Fetch PR metadata:
   ```bash
   gh pr view $ARGUMENTS --json number,title,body,headRefName,baseRefName,commits,files
   ```
   Do not add `closingIssuesReferences` to `--json`; older `gh` releases reject it as an unknown field. Read it through GraphQL instead:
   ```bash
   gh api graphql -F o='{owner}' -F r='{repo}' -F n=$ARGUMENTS -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){closingIssuesReferences(first:10){nodes{number title}}}}}'
   ```
2. Identify the linked Issue number, in this order of precedence:
   1. `closingIssuesReferences.nodes[].number` from the GraphQL query (skip to the next rule if the query fails)
   2. `#N` / `Closes #N` / `Fixes #N` in the PR title or body
   3. `issue-N` in `headRefName` (e.g. `feat/issue-6-explore-map-shell` → `6`)

   If none is found, record "No linked Issue" as a **blocking issue** and continue with ACs inferred from the PR body.

3. Fetch the exact original Issue specification:
   ```bash
   gh issue view <issue-number> --json number,title,body,labels
   ```
4. Read the project specs and pull every Acceptance Criterion referenced by that Issue:
   - `docs/user_stories.md` — `AC X.Y` text (expand ranges like `AC 4.1–4.8` into each AC)
   - `docs/prd.md` — persona/role context
   - `docs/SPRINTS.md` — the Issue's sprint scope, owner, and file boundary. If the Issue is not listed there (e.g. tooling or docs Issues), use the Issue body's **Scope** section as the file boundary and say so in the review.
5. Build an explicit **Requirement Traceability Checklist** covering every requirement from **both** the GitHub Issue body and `docs/user_stories.md`. One line per atomic requirement; split compound ACs (e.g. AC 4.6 → pin color, card fill, badge, unstamped copy):
   ```
   [ ] Req 1 — (Issue #N) <requirement text>
   [ ] Req 2 — (AC 4.5) Tag filter uses AND logic; non-matching pins/cards hidden
   [ ] Req 3 — (AC 4.5) Non-matching storefronts dim to 38% opacity
   ...
   ```
   Note explicitly when the Issue marks an AC as out of scope or deferred.

---

## Step 2 — Inspect Code Diff & Audit via C.L.E.A.R.

1. Get the diff:
   ```bash
   gh pr diff $ARGUMENTS
   ```
   Use `Read`, `Grep`, and `Glob` on the checked-out files for full context when a hunk is insufficient.
2. Verify **every** checklist item against implementation **and** test files. Mark each `Pass`, `Partial`, or `Fail` with `file:line` evidence. A requirement only passes if it is implemented and covered by a test (or an explicit E2E note for Playwright-only journeys). For a **non-runtime PR** (defined under E below), a requirement passes when the diff implements it, with `file:line` evidence; no test is required.
3. **If any requirement is missing or incomplete, the verdict MUST be `REQUEST CHANGES`.**

Then audit each C.L.E.A.R. dimension:

### C — Correctness

- Listed `AC X.Y` items pass (from the Step 1 checklist).
- Exact HTTP status codes per `docs/user_stories.md` and `docs/ARCHITECTURE.md` §3: `201` create, `200` update/delete/activate, `302` unauthenticated USER mutation, `400` Zod failure, `403` RBAC/ownership, `409` raffle re-draw or locked config.
- Edge cases: 0 reviews → `"No ratings yet"` (never `NaN`); repeat check-ins at the same café don't inflate unique café count; `pool.length === 0` issues no tickets; `0 < pool.length < winner_count` → everyone wins; `min(winner_count, pool.length)` without out-of-bounds.
- Domain guardrails (`CLAUDE.md` ADR-2–4, `docs/ARCHITECTURE.md` §4):
  - Soft-delete only: cafés set/clear `deleted_at`; any `DELETE FROM cafes` / `.delete()` on cafés is blocking. Retired cafés render `"(retired)"` in the archive.
  - Raffle is deterministic: lexicographic sort → hash `public_seed` → `mulberry32` → Fisher–Yates; persists `pool_snapshot`, `winners`, `raffle_drawn_at`.
  - Concierge scoring (`avgRating ?? 3 + 1.2·notes + 0.6·tags`), pruning, Haversine × 1.25, and route order live in TypeScript tool code — **never delegated to the LLM**.
  - Single ACTIVE season enforced in a transaction.

### L — Layering

- The diff stays inside the Issue's owned paths from `docs/SPRINTS.md` (or the Issue's Scope section, per Step 1), e.g. `components/explore/**` & `components/map/**` for frontend vs. `supabase/**`, `middleware.ts`, `lib/auth/**`, `lib/raffleEngine.ts` for backend/raffle. Flag unrelated or cross-boundary edits, and unexplained `package.json` changes.
- Leaflet / `react-leaflet` imported only via `next/dynamic(..., { ssr: false })`.
- Server Components for reads, Server Actions / Route Handlers for mutations; pure logic in `lib/*.ts` (camelCase), components in `PascalCase.tsx`.

### E — Evidence

- Tests cover the AC (see the Step 1 checklist).
- Inspect commit order:
  ```bash
  git log --reverse --format='%h %s' <baseRefName>..<headRefName>
  ```
  (fall back to the `commits` array from `gh pr view` if the branch isn't local). For strict TDD Issues, a failing `test:` commit must precede the `feat:`/`fix:` commits it covers; `refactor:` comes after green. Missing RED commits on a runtime PR are blocking.
- **Non-runtime exemption:** a PR is non-runtime when every commit is `chore:` or `docs:` **and** every changed file is under `.claude/**` or `docs/**`, or is a Markdown file (`*.md`). Any change to `app/**`, `components/**`, `lib/**`, `supabase/**`, `middleware.ts`, `package.json`, a lockfile, or a config file makes it a runtime PR. A non-runtime PR needs no RED commit. State in the E row whether the exemption was applied and why.
- Run the quality gate on **every** PR and report actual output (do not claim a pass you didn't see):
  ```bash
  npm run typecheck
  npm run lint
  npx prettier --check --end-of-line auto <changed files>
  npm run test:coverage
  ```
  Run these in a clean temporary worktree of the PR head (`git fetch origin pull/$ARGUMENTS/head` then `git worktree add --detach <tmp-dir> FETCH_HEAD`, followed by `npm ci`) so the checks always test the PR's code, never your current checkout or a dirty tree. Remove the worktree afterwards (`git worktree remove <tmp-dir>`) and state the commit SHA the checks ran against. Scope Prettier to the PR's changed files so pre-existing or untracked files elsewhere don't fail the review; `--end-of-line auto` keeps Windows CRLF checkouts (`core.autocrlf`) from reporting false failures. Coverage targets: pure `lib/` logic ≥ 90%, repo-wide ≥ 70%.
- **Missing scripts:** before running a script, check that it exists on the base branch (`git show <baseRefName>:package.json`). If `typecheck` or `test:coverage` is absent there, report it as `N/A (script not on base)` and do not count it as a failing check. If the PR itself adds runtime code but no matching script, that is still blocking.
- Report CI status for the PR head (failing required checks are blocking):
  ```bash
  gh pr checks $ARGUMENTS
  ```
  If the repo has no workflows, `gh pr checks` prints `no checks reported` and exits with code 1. Report that as "no CI", not as a failing check.

### A — Access

- Server-side RBAC runs **before** any database access: `403` for non-ADMIN on `/admin/*` and season/café/raffle mutations, `403` for cross-user review deletion, `302` OAuth redirect when unauthenticated, `409` on raffle re-draw or locked config. Admin checks that only hide UI are blocking.
- All inputs validated with Zod (`lib/validations/`); text sanitized of `<` / `>`; parameterized queries only.
- No secrets / `.env*` in the diff; external map links use `rel="noopener noreferrer"`.

### R — Readability

- TypeScript strict, no `any`.
- Design rules: `#3B2621` ink, `#F5EFE6` cream, hard-offset 0-blur shadows (no `shadow-sm/md/lg`), rounded corners, fonts via `next/font/google` only (no runtime `@import`), no prototype copy-paste.

---

## Step 3 — Structured Output (Read-Only)

Print the review in this exact structure:

```markdown
## PR #<n> — <title>

**Branch:** <head> → <base> · **Linked Issue:** #<n> <title>

### PR Summary

<2–4 sentences: what the PR does and which ACs it targets>

### Verdict: APPROVE | REQUEST CHANGES | COMMENT

### Requirement Traceability Checklist

| #   | Source   | Requirement | Status                         | Evidence                                    |
| --- | -------- | ----------- | ------------------------------ | ------------------------------------------- |
| 1   | Issue #N | ...         | ✅ Pass / ⚠️ Partial / ❌ Fail | `path/file.tsx:42`, `path/file.test.tsx:88` |

### C.L.E.A.R. Scorecard

| Dimension       | Score (Pass/Warn/Fail) | Notes                                                 |
| --------------- | ---------------------- | ----------------------------------------------------- |
| C — Correctness |                        |                                                       |
| L — Layering    |                        |                                                       |
| E — Evidence    |                        | TDD order, typecheck / lint / Prettier / coverage, CI |
| A — Access      |                        |                                                       |
| R — Readability |                        |                                                       |

### Blocking Issues

1. `file:line` — problem → required fix

### Non-Blocking Suggestions

- `file:line` — suggestion
```

**Verdict rules**

- `REQUEST CHANGES` — any requirement `Fail`/`Partial`, any failing check (`N/A (script not on base)` and "no CI" are not failures), a missing RED commit on a runtime PR, or any security/domain guardrail violation.
- `APPROVE` — every requirement passes, all checks green, no blocking issues.
- `COMMENT` — no blocking issues but open questions the author must answer (e.g. ambiguous AC scope).

End by asking whether the user wants the review posted to GitHub. Only if they explicitly say yes, write the review markdown to a temporary file outside the repo (e.g. `mktemp`) and post it with `gh pr review $ARGUMENTS --comment|--request-changes|--approve --body-file <tmpfile>`. Long Markdown passed through `--body` can break on quotes.
