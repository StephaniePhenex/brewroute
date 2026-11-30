#!/usr/bin/env bash
# Stop: run the Vitest suite before Claude finishes a turn.
# Exit 2 blocks the stop and feeds the failure back to Claude. When
# stop_hook_active is true Claude is already continuing because of this
# hook, so we let it stop to avoid an infinite loop.
set -u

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

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

if ! output=$(npm test --silent 2>&1); then
  echo "Stop hook: npm test failed. Fix the failing tests before finishing." >&2
  echo "$output" | tail -n 40 >&2
  exit 2
fi
exit 0
