// Regenerates lib/supabase/database.types.ts from the local Supabase stack.
//
// `supabase gen types … > file` truncates the file before the CLI runs, so a
// failed run (stack down, CLI missing) leaves it empty. This formats the
// output in memory, writes it to a temp file next to the target, and renames
// it over the target only when generation and formatting both succeed. The
// CLI is pinned and run through `npm exec`, so no global install is needed.
//
// Windows: `npx` is `npx.cmd` there and can't be spawned without a shell, so
// npm's own JS entry point (npm_execpath) runs under this Node binary instead.
import { spawnSync } from "node:child_process";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import prettier from "prettier";

export const SUPABASE_CLI_VERSION = "3.5.0";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const DEFAULT_OUT_FILE = join(rootDir, "lib/supabase/database.types.ts");

/**
 * @param {{ npm_execpath?: string }} [env]
 * @returns {{ command: string; args: string[] }}
 */
export function defaultGenerateCommand(env = process.env) {
  const npmExecPath = env.npm_execpath;
  if (!npmExecPath) {
    throw new Error(
      "npm_execpath is not set. Run this script with `npm run db:types`."
    );
  }
  return {
    command: process.execPath,
    args: [
      npmExecPath,
      "exec",
      "--yes",
      "--",
      `supabase@${SUPABASE_CLI_VERSION}`,
      "gen",
      "types",
      "typescript",
      "--local",
      "--schema",
      "public",
    ],
  };
}

/**
 * @param {string} source
 * @param {string} filepath
 * @returns {Promise<string>}
 */
async function formatWithPrettier(source, filepath) {
  const config = await prettier.resolveConfig(filepath);
  return prettier.format(source, { ...config, filepath });
}

/**
 * @param {{
 *   outFile?: string;
 *   env?: { npm_execpath?: string };
 *   generate?: { command: string; args: string[] };
 *   format?: (source: string, filepath: string) => Promise<string>;
 * }} [options]
 * @returns {Promise<boolean>} true when outFile was replaced
 */
export async function generateDbTypes({
  outFile = DEFAULT_OUT_FILE,
  env = process.env,
  generate,
  format = formatWithPrettier,
} = {}) {
  // Same directory keeps the rename atomic.
  const tmpFile = join(
    dirname(outFile),
    `.${basename(outFile, ".ts")}.${process.pid}.tmp.ts`
  );

  try {
    const { command, args } = generate ?? defaultGenerateCommand(env);
    const gen = spawnSync(command, args, {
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

    const formatted = await format(gen.stdout, outFile);
    writeFileSync(tmpFile, formatted);
    renameSync(tmpFile, outFile);
    return true;
  } catch (error) {
    console.error(
      `db:types: ${error instanceof Error ? error.message : String(error)} ${outFile} left unchanged.`
    );
    return false;
  } finally {
    rmSync(tmpFile, { force: true });
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = (await generateDbTypes()) ? 0 : 1;
}
