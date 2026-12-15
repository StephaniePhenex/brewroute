// npm audit gate for CI (Issue #10, OWASP A06).
//
// Reads `npm audit --json` on stdin and fails on any high or critical
// advisory that is not listed in .github/audit-allowlist.json. Every finding,
// allowlisted or not, is printed, so nothing is hidden. Allowlist entries
// expire: past their `expires` date they fail the gate again.
//
// Usage: npm audit --omit=dev --json | node .github/scripts/audit-gate.mjs
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// RED stubs (Issue #10 review): implemented in the next commit.
/** @param {string} _json @returns {{ url: string, reason: string, expires: string }[]} */
export function parseAllowlist(_json) {
  throw new Error("not implemented");
}
/** @param {unknown} _report @returns {string[]} */
export function validateReport(_report) {
  throw new Error("not implemented");
}
/**
 * @param {unknown} _report
 * @param {{ url: string, reason: string, expires: string }[]} _allowlist
 * @param {string} _today
 * @returns {{ ok: boolean, lines: string[], errors: string[] }}
 */
export function evaluateAudit(_report, _allowlist, _today) {
  throw new Error("not implemented");
}

function main() {
  const BLOCKING = new Set(["high", "critical"]);
  const allowlist = JSON.parse(
    readFileSync(new URL("../audit-allowlist.json", import.meta.url), "utf8")
  ).advisories;
  const report = JSON.parse(readFileSync(0, "utf8"));
  const today = new Date().toISOString().slice(0, 10);

  const findings = [];
  for (const [name, vuln] of Object.entries(report.vulnerabilities ?? {})) {
    for (const via of vuln.via) {
      if (typeof via === "string") continue; // transitive pointer, listed itself
      findings.push({
        name,
        severity: via.severity,
        url: via.url,
        title: via.title,
      });
    }
  }

  let failures = 0;
  for (const f of findings) {
    const entry = allowlist.find((a) => a.url === f.url);
    const allowed = entry && entry.expires >= today;
    const blocking = BLOCKING.has(f.severity) && !allowed;
    if (blocking) failures++;
    const tag = blocking ? "FAIL" : allowed ? "ALLOWLISTED" : "report";
    console.log(
      `${tag.padEnd(11)} ${f.severity.padEnd(8)} ${f.name} ${f.url} ${f.title}`
    );
    if (allowed)
      console.log(
        `            reason: ${entry.reason} (expires ${entry.expires})`
      );
  }

  const totals = report.metadata?.vulnerabilities ?? {};
  console.log(`\nTotals: ${JSON.stringify(totals)}`);
  if (failures > 0) {
    console.error(`${failures} high/critical advisories are not allowlisted.`);
    process.exit(1);
  }
  console.log("No unallowlisted high/critical advisories.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
