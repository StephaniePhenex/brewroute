// @vitest-environment node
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
import { generateDbTypes } from "./db-types.mjs";

const EXISTING = "export type Database = { existing: true };\n";

// Stand-ins for the Supabase CLI and Prettier, run with this Node binary.
function nodeScript(source: string) {
  return { command: process.execPath, args: ["-e", source] };
}
const noopFormat = nodeScript("");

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
  });

  it("keeps the existing file when the CLI exits non-zero", () => {
    const ok = generateDbTypes({
      outFile,
      generate: nodeScript("process.stdout.write('partial'); process.exit(1)"),
      format: noopFormat,
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });

  it("keeps the existing file when the CLI cannot be spawned", () => {
    const ok = generateDbTypes({
      outFile,
      generate: { command: join(dir, "missing-supabase"), args: [] },
      format: noopFormat,
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
  });

  it("keeps the existing file when the CLI exits 0 with no output", () => {
    const ok = generateDbTypes({
      outFile,
      generate: nodeScript(""),
      format: noopFormat,
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
  });

  it("keeps the existing file when formatting fails", () => {
    const ok = generateDbTypes({
      outFile,
      generate: nodeScript(
        "process.stdout.write('export type Database = {};')"
      ),
      format: nodeScript("process.exit(2)"),
    });

    expect(ok).toBe(false);
    expect(readFileSync(outFile, "utf8")).toBe(EXISTING);
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });

  it("replaces the file with the formatted output on success", () => {
    const ok = generateDbTypes({
      outFile,
      generate: nodeScript(
        "process.stdout.write('export type Database = {};')"
      ),
      // Appends a newline to the file passed as the last argument.
      format: nodeScript(
        "const f = process.argv.at(-1); const fs = require('node:fs'); fs.appendFileSync(f, '\\n')"
      ),
    });

    expect(ok).toBe(true);
    expect(readFileSync(outFile, "utf8")).toBe("export type Database = {};\n");
    expect(readdirSync(dir)).toEqual(["database.types.ts"]);
  });
});
