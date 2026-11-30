"use client";

import { useSession } from "@clerk/nextjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useMemo } from "react";
import type { Database } from "./database.types";
import { supabaseAnonKey, supabaseUrl } from "./env";

export type BrowserSupabaseClient = SupabaseClient<Database>;

// Supabase verifies the Clerk session token natively (third-party auth), so
// the browser client sends it as-is: `sub` maps to users.auth_subject in RLS.
// A null token means the request runs as `anon`. Never uses the service key.
export function createBrowserSupabaseClient(
  getToken: () => Promise<string | null>
): BrowserSupabaseClient {
  return createClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    accessToken: getToken,
  });
}

// One client per Clerk session; the token is fetched (and refreshed by
// Clerk) on every request.
export function useSupabaseClient(): BrowserSupabaseClient {
  const { session } = useSession();
  return useMemo(
    () => createBrowserSupabaseClient(async () => session?.getToken() ?? null),
    [session]
  );
}
