"use client";

import { useSession } from "@clerk/nextjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useLayoutEffect, useMemo, useRef } from "react";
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

// One client per Clerk session id; the token is fetched (and refreshed by
// Clerk) on every request. Clerk hands out a new session object on token
// refreshes, so the latest one is read through a ref instead of rebuilding
// the client.
export function useSupabaseClient(): BrowserSupabaseClient {
  const { session } = useSession();
  const sessionRef = useRef(session);
  useLayoutEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const sessionId = session?.id;
  return useMemo(
    () =>
      createBrowserSupabaseClient(
        async () => (await sessionRef.current?.getToken()) ?? null
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when the session id changes
    [sessionId]
  );
}
