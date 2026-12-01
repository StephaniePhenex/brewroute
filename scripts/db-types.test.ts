// @vitest-environment node
import * as childProcess from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defaultGenerateCommand,
  generateDbTypes,
  SUPABASE_CLI_VERSION,
} from "./db-types.mjs";

// Pass-through spy so tests can assert on how the CLI is spawned.
vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return { ...actual, spawnSync: vi.fn(actual.spawnSync) };
});

const EXISTING = "export type Database = { existing: true };\n";

// Stand-in for the Supabase CLI, run with this Node binary.
function nodeScript(source: string) {
  return { command: process.execPath, args: ["-e", source] };
}
const printTypes = nodeScript(
  "process.stdout.write('export type Database = {existing: false}')"
);

describe("defaultGenerateCommand", () => {
  it("runs npm's JS entry point under this Node binary, never bare npx", () => {
    const { command, args } = defaultGenerateCommand({
      npm_execpath: "/usr/lib/node_modules/npm/bin/npm-cli.js",
    });

    expect(command).toBe(process.execPath);
    expect(command).not.toMatch(/npx/);
    expect(args).toEqual([
      "/usr/lib/node_modules/npm/bin/npm-cli.js",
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
    ]);
  });

  it("explains how to run the script when npm_execpath is missing", () => {
    expect(() => defaultGenerateCommand({})).toThrow(
      "npm_execpath is not set. Run this script with `npm run db:types`."
    );
  });
});

describe("generateDbTypes", () => {
  let dir: string;
  let outFile: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "db-types-"));
    outFile = join(dir, "database.types.ts");
    writeFileSync(outFile, EXISTING);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
    vi.mocked(childProcess.spawnSync).mockClear();
  });

  it("spawns the default command without a shell", async () => {
    // npm_execpath points at a script that exits 1, so nothing is replaced.
    const fakeNpm = join(dir, "fake-npm.js");
    writeFileSync(fakeNpm, "process.exit(1)");

    const ok = await generateDbTypes({
      outFile,
      env: { npm_execpath: fakeNpm },
    });

    expect(ok).toBe(false);
    const spawnSync = vi.mocked(childProcess.spawnSync);
    expect(spawnSync).toHaveBeenCalledOnce();
    const [command, args, options] = spawnSync.mock.calls[0];
    expect(command).toBe(process.execPath);
    expect(args?.[0]).toBe(fakeNpm);
    expect(options).not.toHaveProperty("shell");
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
  });

  it("keeps the existing file when npm_execpath is missing", async () => {
    const ok = await generateDbTypes({ outFile, env: {} });

    expect(ok).toBe(false);
    expect(childProcess.spawnSync).not.toHaveBeenCalled();
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("npm run db:types")
    );
  });

  it("keeps the existing file when the CLI exits non-zero", async () => {
    const ok = await generateDbTypes({
      outFile,
      generate: nodeScript("process.stdout.write('partial'); process.exit(1)"),
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });

  it("keeps the existing file when the CLI cannot be spawned", async () => {
    const ok = await generateDbTypes({
      outFile,
      generate: { command: join(dir, "missing-supabase"), args: [] },
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
  });

  it("keeps the existing file when the CLI exits 0 with no output", async () => {
    const ok = await generateDbTypes({ outFile, generate: nodeScript("") });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
  });

  it("keeps the existing file when formatting fails", async () => {
    const ok = await generateDbTypes({
      outFile,
      generate: printTypes,
      format: async () => {
        throw new Error("SyntaxError: unexpected token.");
      },
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });

  it("replaces the file with Prettier-formatted output on success", async () => {
    const ok = await generateDbTypes({ outFile, generate: printTypes });

    expect(ok).toBe(true);
    expect(readFileSync(outFile, "utf8")).toBe(
      "export type Database = { existing: false };\n"
    );
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });
});
