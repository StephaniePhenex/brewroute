import { planRouteAction } from "@/app/concierge/actions";
import { ConciergeView } from "@/app/concierge/ConciergeView";
import { getRequestExplorerSession } from "@/lib/auth/requestSession";
import { liveCafes, stampCounter, stampedCafeIds } from "@/lib/exploreUtils";
import { getExploreData } from "@/lib/queries/explore";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Per-request: the stamp counter depends on the Clerk session.
export const dynamic = "force-dynamic";

// Middleware already 302s signed-out visitors to sign-in (AC 5.1), and the
// action re-checks the session on every plan. The page reads the season only
// for its title and the masthead counter; the tools query on submit.
export default async function ConciergePage() {
  const [data, session] = await Promise.all([
    getExploreData(createServerSupabaseClient()),
    getRequestExplorerSession(),
  ]);

  const live = data ? liveCafes(data.cafes) : [];
  const stamped = data
    ? stampedCafeIds(
        data.reviews,
        session,
        data.season.id,
        new Set(live.map((c) => c.id))
      )
    : new Set<string>();

  return (
    <ConciergeView
      seasonName={data?.season.name ?? null}
      counter={stampCounter(session, stamped.size, live.length)}
      session={session}
      onPlan={planRouteAction}
    />
  );
}
