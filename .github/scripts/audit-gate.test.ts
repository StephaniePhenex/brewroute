// @vitest-environment node
// Regression tests for the CI npm audit gate (Issue #10, OWASP A06).
// The gate must fail closed: npm errors (registry unreachable), missing
// metadata or any report it can't fully account for exit 1, never 0.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  evaluateAudit,
  parseAllowlist,
  validateReport,
} from "./audit-gate.mjs";

const GATE = ".github/scripts/audit-gate.mjs";
const FIXTURES = ".github/scripts/fixtures/audit";

function fixtureText(name: string): string {
  return readFileSync(`${FIXTURES}/${name}.json`, "utf8");
}
function fixture(name: string): Record<string, unknown> {
  return JSON.parse(fixtureText(name));
}
function runGate(stdin: string) {
  return spawnSync(process.execPath, [GATE], {
    input: stdin,
    encoding: "utf8",
  });
}

// The four real postcss advisories, as in .github/audit-allowlist.json.
const ALLOWLIST = [
  "https://github.com/advisories/GHSA-qx2v-qp2m-jg93",
  "https://github.com/advisories/GHSA-6g55-p6wh-862q",
  "https://github.com/advisories/GHSA-fxqj-rqcc-2cmp",
  "https://github.com/advisories/GHSA-r28c-9q8g-f849",
].map((url) => ({ url, reason: "test", expires: "2027-02-28" }));
const TODAY = "2026-12-14";

describe("audit gate: untrustworthy npm output fails closed", () => {
  it("rejects the real npm ECONNREFUSED output (error, no vulnerabilities)", () => {
    const errors = validateReport(fixture("econnrefused"));
    expect(errors.join("\n")).toMatch(/npm audit failed.*ECONNREFUSED/);
    expect(evaluateAudit(fixture("econnrefused"), ALLOWLIST, TODAY).ok).toBe(
      false
    );
  });

  it("rejects a report with an error key even if it also has data", () => {
    const report = { ...fixture("zero-vulnerabilities"), error: {} };
    expect(evaluateAudit(report, ALLOWLIST, TODAY).ok).toBe(false);
  });

  it("rejects a report without metadata.vulnerabilities", () => {
    expect(
      evaluateAudit(fixture("missing-metadata"), ALLOWLIST, TODAY).ok
    ).toBe(false);
    const noCounts = { ...fixture("zero-vulnerabilities"), metadata: {} };
    expect(validateReport(noCounts).join("\n")).toMatch(
      /metadata\.vulnerabilities/
    );
  });

  it.each([
    ["null", null],
    ["an array", []],
    ["a string", "ok"],
    ["an empty object", {}],
  ])("rejects %s", (_label, report) => {
    expect(evaluateAudit(report, ALLOWLIST, TODAY).ok).toBe(false);
  });

  it("rejects an unknown report version", () => {
    const report = {
      ...fixture("zero-vulnerabilities"),
      auditReportVersion: 1,
    };
    expect(validateReport(report).join("\n")).toMatch(/auditReportVersion/);
  });

  it("rejects counts that don't match the listed packages", () => {
    // metadata says 1 critical, but no package is listed: a finding the gate
    // can't see must not pass silently.
    const report = fixture("zero-vulnerabilities") as {
      metadata: { vulnerabilities: Record<string, number> };
    };
    report.metadata.vulnerabilities.critical = 1;
    report.metadata.vulnerabilities.total = 1;
    expect(evaluateAudit(report, ALLOWLIST, TODAY).ok).toBe(false);
  });

  it("rejects malformed advisories (unknown severity, missing url, dangling via)", () => {
    const base = fixture("unallowlisted-critical") as {
      vulnerabilities: Record<string, { via: unknown[]; severity: string }>;
    };
    const badSeverity = structuredClone(base);
    badSeverity.vulnerabilities["example-lib"].severity = "severe";
    expect(evaluateAudit(badSeverity, ALLOWLIST, TODAY).ok).toBe(false);

    const noUrl = structuredClone(base);
    noUrl.vulnerabilities["example-lib"].via = [{ severity: "critical" }];
    expect(evaluateAudit(noUrl, ALLOWLIST, TODAY).ok).toBe(false);

    const dangling = structuredClone(base);
    dangling.vulnerabilities["example-lib"].via = ["not-listed"];
    expect(evaluateAudit(dangling, ALLOWLIST, TODAY).ok).toBe(false);

    const viaNotArray = structuredClone(base);
    viaNotArray.vulnerabilities["example-lib"].via = "x" as unknown as [];
    expect(evaluateAudit(viaNotArray, ALLOWLIST, TODAY).ok).toBe(false);
  });
});

describe("audit gate: valid reports keep the allowlist and expiry rules", () => {
  it("passes an ordinary zero-vulnerability report", () => {
    expect(validateReport(fixture("zero-vulnerabilities"))).toEqual([]);
    const result = evaluateAudit(
      fixture("zero-vulnerabilities"),
      ALLOWLIST,
      TODAY
    );
    expect(result).toMatchObject({ ok: true, errors: [] });
  });

  it("passes the real allowlisted postcss findings and prints each one", () => {
    const result = evaluateAudit(
      fixture("allowlisted-postcss"),
      ALLOWLIST,
      TODAY
    );
    expect(result.ok).toBe(true);
    expect(
      result.lines.filter((l) => l.startsWith("ALLOWLISTED"))
    ).toHaveLength(4);
  });

  it("still passes on the expiry date and fails the day after", () => {
    const report = fixture("allowlisted-postcss");
    expect(evaluateAudit(report, ALLOWLIST, "2027-02-28").ok).toBe(true);
    const expired = evaluateAudit(report, ALLOWLIST, "2027-03-01");
    expect(expired.ok).toBe(false);
    expect(expired.errors.join("\n")).toMatch(/2 high\/critical/);
  });

  it("fails an unallowlisted critical finding", () => {
    const result = evaluateAudit(
      fixture("unallowlisted-critical"),
      ALLOWLIST,
      TODAY
    );
    expect(result.ok).toBe(false);
    expect(result.lines.some((l) => l.startsWith("FAIL"))).toBe(true);
  });

  it("reports, but does not fail, an unallowlisted moderate finding", () => {
    const report = fixture("unallowlisted-critical") as {
      vulnerabilities: Record<
        string,
        { severity: string; via: { severity: string }[] }
      >;
      metadata: { vulnerabilities: Record<string, number> };
    };
    report.vulnerabilities["example-lib"].severity = "moderate";
    report.vulnerabilities["example-lib"].via[0].severity = "moderate";
    report.metadata.vulnerabilities.critical = 0;
    report.metadata.vulnerabilities.moderate = 1;
    const result = evaluateAudit(report, ALLOWLIST, TODAY);
    expect(result.ok).toBe(true);
    expect(result.lines.some((l) => l.startsWith("report"))).toBe(true);
  });

  it("rejects a malformed allowlist", () => {
    expect(() => parseAllowlist("{}")).toThrow();
    expect(() =>
      parseAllowlist(
        JSON.stringify({ advisories: [{ url: "x", expires: "soon" }] })
      )
    ).toThrow();
  });
});

describe("audit gate CLI exit status", () => {
  it.each([
    ["the real ECONNREFUSED output", fixtureText("econnrefused")],
    ["missing metadata", fixtureText("missing-metadata")],
    ["an unallowlisted critical", fixtureText("unallowlisted-critical")],
    ["empty stdin (npm printed nothing)", ""],
    ["invalid JSON", "{not json"],
  ])("exits 1 for %s", (_label, stdin) => {
    const run = runGate(stdin);
    expect(run.status).toBe(1);
    expect(run.stdout).not.toMatch(/No unallowlisted/);
  });

  it("exits 0 for an ordinary zero-vulnerability report", () => {
    const run = runGate(fixtureText("zero-vulnerabilities"));
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/No unallowlisted high\/critical advisories/);
  });
});
