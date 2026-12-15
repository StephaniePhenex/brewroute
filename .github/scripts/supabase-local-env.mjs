// Prints the local Supabase stack's API URL and anon key as KEY=value lines
// for $GITHUB_ENV, so the app under test talks to the throwaway stack started
// earlier in the job. These are the CLI's fixed local development values, not
// project secrets. Fails loudly if the stack is not running or a value is
// missing; it never falls back to a hosted project.
import { execFileSync } from "node:child_process";

const version = process.env.SUPABASE_CLI_VERSION;
if (!version) throw new Error("SUPABASE_CLI_VERSION is not set");

const raw = execFileSync(
  "npx",
  ["--yes", `supabase@${version}`, "status", "-o", "json"],
  { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
);
const status = JSON.parse(raw.slice(raw.indexOf("{")));

function pick(...names) {
  for (const name of names) if (status[name]) return status[name];
  throw new Error(`supabase status has none of ${names.join(", ")}`);
}

const url = pick("API_URL");
const anonKey = pick("ANON_KEY", "PUBLISHABLE_KEY");
const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") {
  throw new Error(`expected a local Supabase API, got host ${host}`);
}

process.stdout.write(
  `NEXT_PUBLIC_SUPABASE_URL=${url}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}\n`
);
