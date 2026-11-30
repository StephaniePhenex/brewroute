import "server-only";

import { auth } from "@clerk/nextjs/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { requireEnv, supabaseAnonKey, supabaseUrl } from "./env";

export type ServerSupabaseClient = SupabaseClient<Database>;

// For Server Components, Server Actions and Route Handlers. Uses the anon key
// plus the caller's Clerk session token, so RLS applies exactly as it does in
// the browser. Create one per request; the token is read lazily per query.
export function createServerSupabaseClient(): ServerSupabaseClient {
  return createClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    accessToken: async () => (await auth()).getToken(),
  });
}

// Bypasses RLS. Only for trusted server code that has already checked the
// caller's role (e.g. persisting raffle results, ADR-4). Never import this
// from a client component; `server-only` fails the build if you do.
export function createAdminSupabaseClient(): ServerSupabaseClient {
  return createClient<Database>(
    supabaseUrl(),
    requireEnv(
      "SUPABASE_SERVICE_ROLE_KEY",
      process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
