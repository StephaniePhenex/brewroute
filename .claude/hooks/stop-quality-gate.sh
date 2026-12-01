#!/usr/bin/env bash
# Stop: run ESLint and the Vitest suite before Claude finishes a turn.
# Exit 2 blocks the stop and feeds the failure back to Claude. When
# stop_hook_active is true Claude is already continuing because of this
# hook, so we let it stop to avoid an infinite loop. During a Strict TDD
# RED phase, create .claude/.red-phase to skip the gate.
set -u

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -f .claude/.red-phase ] && exit 0

active=$(node -e '
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    process.stdout.write(String(JSON.parse(raw).stop_hook_active === true));
  } catch {
    process.stdout.write("false");
  }
});
')

[ "$active" = "true" ] && exit 0

for script in lint test; do
  if ! output=$(npm run "$script" --silent 2>&1); then
    echo "Stop hook: npm run $script failed. Fix it before finishing." >&2
    echo "$output" | tail -n 40 >&2
    exit 2
  fi
done
exit 0
