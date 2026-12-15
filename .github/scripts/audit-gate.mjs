// npm audit gate for CI (Issue #10, OWASP A06).
//
// Reads `npm audit --json` on stdin and fails on any high or critical
// advisory that is not listed in .github/audit-allowlist.json. Every finding,
// allowlisted or not, is printed, so nothing is hidden. Allowlist entries
// expire: past their `expires` date they fail the gate again.
//
// It fails closed. Output it can't fully account for exits 1: an npm error
// (for example the registry is unreachable: `{"message", "error"}`), empty or
// invalid JSON, a missing `metadata.vulnerabilities`, an unknown report
// version, a malformed advisory, or counts that don't match the packages
// listed. Only a complete, consistent report can pass.
//
// Usage: npm audit --omit=dev --json | node .github/scripts/audit-gate.mjs
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const BLOCKING = new Set(["high", "critical"]);
const SEVERITIES = ["info", "low", "moderate", "high", "critical"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** @typedef {{ url: string, reason: string, expires: string }} AllowlistEntry */
/** @typedef {{ ok: boolean, lines: string[], errors: string[] }} AuditResult */

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
const isObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Parses .github/audit-allowlist.json. Throws if any entry lacks a url, a
 * reason or a YYYY-MM-DD expiry, so a typo can't silently allow everything.
 * @param {string} json
 * @returns {AllowlistEntry[]}
 */
export function parseAllowlist(json) {
  const parsed = JSON.parse(json);
  if (!isObject(parsed) || !Array.isArray(parsed.advisories))
    throw new Error("allowlist must be an object with an advisories array");
  return parsed.advisories.map((entry, i) => {
    if (
      !isObject(entry) ||
      typeof entry.url !== "string" ||
      entry.url === "" ||
      typeof entry.reason !== "string" ||
      typeof entry.expires !== "string" ||
      !DATE.test(entry.expires)
    )
      throw new Error(
        `allowlist entry ${i} needs url, reason and expires (YYYY-MM-DD)`
      );
    return { url: entry.url, reason: entry.reason, expires: entry.expires };
  });
}

/**
 * Returns every reason the report can't be trusted. Empty means it is a
 * complete npm audit v2 report whose counts match the packages it lists.
 * @param {unknown} report
 * @returns {string[]}
 */
export function validateReport(report) {
  if (!isObject(report)) return ["npm audit output is not a JSON object"];
  if ("error" in report) {
    const detail = String(
      report.message ?? report.error?.code ?? "unknown error"
    );
    return [`npm audit failed: ${detail.slice(0, 300)}`];
  }
  const errors = [];
  if (report.auditReportVersion !== 2)
    errors.push(
      `unsupported auditReportVersion ${JSON.stringify(report.auditReportVersion)} (expected 2)`
    );
  const counts = report.metadata?.vulnerabilities;
  if (!isObject(counts)) errors.push("missing metadata.vulnerabilities");
  if (!isObject(report.vulnerabilities))
    errors.push("missing vulnerabilities object");
  if (errors.length > 0) return errors;

  /** @type {Record<string, number>} */
  const tally = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  for (const [name, vuln] of Object.entries(report.vulnerabilities)) {
    if (!isObject(vuln) || !SEVERITIES.includes(vuln.severity)) {
      errors.push(`${name}: missing or unknown severity`);
      continue;
    }
    tally[vuln.severity]++;
    if (!Array.isArray(vuln.via) || vuln.via.length === 0) {
      errors.push(`${name}: via must be a non-empty array`);
      continue;
    }
    for (const via of vuln.via) {
      if (typeof via === "string") {
        // A transitive pointer must name a package listed in this report.
        if (!(via in report.vulnerabilities))
          errors.push(`${name}: via "${via}" is not listed in the report`);
      } else if (
        !isObject(via) ||
        !SEVERITIES.includes(via.severity) ||
        typeof via.url !== "string" ||
        via.url === ""
      ) {
        errors.push(`${name}: advisory without a known severity and url`);
      }
    }
  }
  for (const s of [...SEVERITIES, "total"]) {
    if (!Number.isInteger(counts[s]) || counts[s] < 0)
      errors.push(`metadata.vulnerabilities.${s} is not a count`);
  }
  const listed = Object.keys(report.vulnerabilities).length;
  if (errors.length === 0) {
    for (const s of SEVERITIES)
      if (counts[s] !== tally[s])
        errors.push(
          `metadata counts ${counts[s]} ${s} but ${tally[s]} are listed`
        );
    if (counts.total !== listed)
      errors.push(
        `metadata total ${counts.total} doesn't match ${listed} listed`
      );
  }
  return errors;
}

/**
 * The gate's decision. `today` is YYYY-MM-DD; an entry is honoured through
 * its `expires` date and fails again the day after.
 * @param {unknown} report
 * @param {AllowlistEntry[]} allowlist
 * @param {string} today
 * @returns {AuditResult}
 */
export function evaluateAudit(report, allowlist, today) {
  const invalid = validateReport(report);
  if (invalid.length > 0)
    return {
      ok: false,
      lines: [],
      errors: ["npm audit output can't be trusted, so the gate fails:"].concat(
        invalid.map((e) => `  - ${e}`)
      ),
    };
  const valid = /** @type {Record<string, any>} */ (report);

  const lines = [];
  let failures = 0;
  for (const [name, vuln] of Object.entries(valid.vulnerabilities)) {
    for (const via of vuln.via) {
      if (typeof via === "string") continue; // transitive pointer, listed itself
      const entry = allowlist.find((a) => a.url === via.url);
      const allowed = entry !== undefined && entry.expires >= today;
      const blocking = BLOCKING.has(via.severity) && !allowed;
      if (blocking) failures++;
      const tag = blocking ? "FAIL" : allowed ? "ALLOWLISTED" : "report";
      lines.push(
        `${tag.padEnd(11)} ${via.severity.padEnd(8)} ${name} ${via.url} ${via.title}`
      );
      if (allowed)
        lines.push(
          `            reason: ${entry.reason} (expires ${entry.expires})`
        );
    }
  }
  lines.push(`\nTotals: ${JSON.stringify(valid.metadata.vulnerabilities)}`);
  if (failures > 0)
    return {
      ok: false,
      lines,
      errors: [`${failures} high/critical advisories are not allowlisted.`],
    };
  lines.push("No unallowlisted high/critical advisories.");
  return { ok: true, lines, errors: [] };
}

function main() {
  let result;
  try {
    const allowlist = parseAllowlist(
      readFileSync(new URL("../audit-allowlist.json", import.meta.url), "utf8")
    );
    const input = readFileSync(0, "utf8");
    if (input.trim() === "")
      throw new Error("npm audit printed nothing on stdout");
    result = evaluateAudit(
      JSON.parse(input),
      allowlist,
      new Date().toISOString().slice(0, 10)
    );
  } catch (error) {
    console.error(
      `audit gate failed closed: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exit(1);
  }
  for (const line of result.lines) console.log(line);
  for (const line of result.errors) console.error(line);
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
