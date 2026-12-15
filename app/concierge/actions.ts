"use server";
// planRoute Server Action (Issue #11). Wiring only: the logic and its tests
// live in lib/concierge/planRoute.ts. Every query uses the caller's Clerk
// token (createServerSupabaseClient), never the service key, and the tools
// only read. Narration needs ANTHROPIC_API_KEY (server-only); without it the
// route is still planned and `narrative` is null.
//
// Each plan spends one call from the caller's shared per-user budget
// (public.consume_rate_limit, Issue #31). The users row is ensured first,
// because the RPC raises 42501 without one.
//
// The planner calls `planRouteAction(input)` and handles the result:
//   302 → location.assign(result.location)
//   400 → result.fieldErrors / result.formError inline
//   200 → step log, then the itinerary card
//   429 / 500 → result.formError
import Anthropic from "@anthropic-ai/sdk";
import { auth, currentUser } from "@clerk/nextjs/server";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
} from "@/lib/auth/session";
import { createClaudeNarrator } from "@/lib/concierge/claudeNarrator";
import { planRoute, type PlanRouteResult } from "@/lib/concierge/planRoute";
import {
  consumeConciergeRateLimit,
  createSupabaseConciergeSource,
  getActiveSeasonId,
} from "@/lib/concierge/supabaseSource";
import {
  createServerSupabaseClient,
  type ServerSupabaseClient,
} from "@/lib/supabase/server";

export async function planRouteAction(
  input: unknown
): Promise<PlanRouteResult> {
  // Created on first use: planRoute reads the season only after the sign-in
  // check and validation.
  let client: ServerSupabaseClient | undefined;
  const supabase = () => (client ??= createServerSupabaseClient());
  const apiKey = process.env.ANTHROPIC_API_KEY;

  return planRoute(input, {
    isSignedIn: async () => (await auth()).userId !== null,
    consumeRateLimit: async () => {
      await getExplorerSession({
        getClerkUserId: async () => (await auth()).userId,
        getDisplayName: async () =>
          displayNameFromClerkUser(await currentUser()),
        ensureUser: supabaseEnsureUser(supabase()),
      });
      return consumeConciergeRateLimit(supabase());
    },
    getActiveSeasonId: () => getActiveSeasonId(supabase()),
    getSource: () => createSupabaseConciergeSource(supabase()),
    // A stalled narration gives up after 15 s (one retry) and the route
    // comes back with `narrative: null` instead of hitting the function limit.
    narrator: apiKey
      ? createClaudeNarrator(
          new Anthropic({ apiKey, timeout: 15_000, maxRetries: 1 })
        )
      : undefined,
  });
}
