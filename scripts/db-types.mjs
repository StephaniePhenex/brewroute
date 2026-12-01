// Regenerates lib/supabase/database.types.ts from the local Supabase stack.
//
// `supabase gen types … > file` truncates the file before the CLI runs, so a
// failed run (stack down, CLI missing) leaves it empty. This writes to a temp
// file next to the target, formats it, and renames it over the target only
// when every step exits 0. The CLI is pinned and run through npx, so no global
// install is needed.
import { spawnSync } from "node:child_process";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SUPABASE_CLI_VERSION = "3.5.0";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const DEFAULT_OUT_FILE = join(rootDir, "lib/supabase/database.types.ts");

const DEFAULT_GENERATE = {
  command: "npx",
  args: [
    "--yes",
    `supabase@${SUPABASE_CLI_VERSION}`,
    "gen",
    "types",
    "typescript",
    "--local",
    "--schema",
    "public",
  ],
};

const DEFAULT_FORMAT = {
  command: "npx",
  args: ["--no-install", "prettier", "--write"],
};

/**
 * @param {{
 *   outFile?: string;
 *   generate?: { command: string; args: string[] };
 *   format?: { command: string; args: string[] };
 * }} [options]
 * @returns {boolean} true when outFile was replaced
 */
export function generateDbTypes({
  outFile = DEFAULT_OUT_FILE,
  generate = DEFAULT_GENERATE,
  format = DEFAULT_FORMAT,
} = {}) {
  // Same directory keeps the rename atomic; the .ts suffix lets Prettier
  // pick the TypeScript parser.
  const tmpFile = join(
    dirname(outFile),
    `.${basename(outFile, ".ts")}.${process.pid}.tmp.ts`
  );

  try {
    const gen = spawnSync(generate.command, generate.args, {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      maxBuffer: 64 * 1024 * 1024,
    });
    if (gen.status !== 0 || !gen.stdout.trim()) {
      console.error(
        `db:types: type generation failed (exit ${gen.status ?? gen.error?.message}); ${outFile} left unchanged.`
      );
      return false;
    }
    writeFileSync(tmpFile, gen.stdout);

    const fmt = spawnSync(format.command, [...format.args, tmpFile], {
      cwd: rootDir,
      stdio: "inherit",
    });
    if (fmt.status !== 0) {
      console.error(
        `db:types: formatting failed (exit ${fmt.status ?? fmt.error?.message}); ${outFile} left unchanged.`
      );
      return false;
    }

    renameSync(tmpFile, outFile);
    return true;
  } finally {
    rmSync(tmpFile, { force: true });
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = generateDbTypes() ? 0 : 1;
}
