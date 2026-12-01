#!/usr/bin/env bash
# PostToolUse (Edit|Write): run Prettier on the edited .ts/.tsx/.md file.
# Reads the hook payload from stdin. Never blocks the edit.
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
  *.ts | *.tsx | *.md) ;;
  *) exit 0 ;;
esac

[ -f "$file_path" ] || exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
# Files under .prettierignore (e.g. docs/) are skipped by Prettier itself.
npx --no-install prettier --write --log-level warn "$file_path" >&2 || true
exit 0
