#!/usr/bin/env bash
# PostToolUse (Edit|Write): run `tsc --noEmit` after a .ts/.tsx edit.
# Exit 2 feeds type errors back to Claude; the edit itself is kept.
set -u

file_path=$(node -e '
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    const input = JSON.parse(raw).tool_input ?? {};
    process.stdout.write(input.file_path ?? "");
  } catch {}
});
')

case "$file_path" in
  *.ts | *.tsx) ;;
  *) exit 0 ;;
esac

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

if ! output=$(npx --no-install tsc --noEmit 2>&1); then
  echo "PostToolUse hook: tsc --noEmit failed after editing $file_path." >&2
  echo "$output" | tail -n 40 >&2
  exit 2
fi
exit 0
