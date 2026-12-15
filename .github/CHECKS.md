# CI checks: required vs informational

Which GitHub Actions checks should block a merge, and which only inform. Making a check **required** is a repository setting (branch ruleset on `main`), done by a maintainer. Nothing in this repository can turn it on by itself.

| Workflow              | Check                                            | Status        | Blocks merge?                                                                                  |
| :-------------------- | :----------------------------------------------- | :------------ | :--------------------------------------------------------------------------------------------- |
| `ci.yml` (#10)        | Typecheck, lint, format, tests + coverage, build | Required      | Yes. Fails under 70% repo-wide or 90% `lib/**` coverage.                                       |
| `ci.yml` (#10)        | npm audit                                        | Required      | Yes, for unallowlisted high/critical production advisories. Fails closed on npm errors.        |
| `ci.yml` (#10)        | Database tests (pgTAP)                           | Required      | Yes. Local throwaway Supabase stack; nothing hosted.                                           |
| `ci.yml` (#10)        | Playwright E2E (public journeys)                 | Required      | Yes. Placeholder Clerk keys; no secrets.                                                       |
| `ci.yml` (#10)        | Playwright E2E (signed-in journeys)              | Opt-in        | Not yet. Skipped until `E2E_ENABLED=true` and the #40 fixtures exist.                          |
| `security.yml` (#42)  | Gitleaks                                         | Required      | Yes. Full history, `--redact`, pinned and checksum-verified binary.                            |
| `ai-review.yml` (#42) | Claude review (advisory)                         | Informational | Never. `continue-on-error`; off unless `AI_REVIEW_ENABLED=true` and `ANTHROPIC_API_KEY` exist. |

Make a check required only after it has run green on `main`. Re-check names here when a job is renamed: the ruleset matches on the check name.

## Maintainer setup (not done by any PR)

1. **Required checks:** in the `main` ruleset, add the five "Required" checks above.
2. **AI review (optional):** add the `ANTHROPIC_API_KEY` secret (a key with a spend limit) and set the repository variable `AI_REVIEW_ENABLED=true`. Remove the variable to turn it off.
3. **Gitleaks findings:** if a real secret is found, rotate it first, then remove it from history or allowlist the exact rotated value in `.gitleaks.toml` with a reason. Never allowlist a path or a whole rule.
