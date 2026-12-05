import { ExploreView } from "@/components/explore/ExploreView";
import { getRequestExplorerSession } from "@/lib/auth/requestSession";
import { parseRouteParam, routeOverlayFor } from "@/lib/concierge/routeParam";
import { getExploreData } from "@/lib/queries/explore";
import { createServerSupabaseClient } from "@/lib/supabase/server";

interface ExplorePageProps {
  searchParams: Promise<{
    cafe?: string | string[];
    route?: string | string[];
  }>;
}

// Per-request: stamps depend on the Clerk session. Also stops the build from
// trying to prerender `/`, where the Supabase client's eager Realtime token
// call would hit `headers()` and log a dynamic-usage error.
export const dynamic = "force-dynamic";

// EXPLORE reads the ACTIVE season with the user-scoped client, so RLS gives
// signed-out visitors the public view and the session decides stamp state.
export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const [{ cafe, route }, data, session] = await Promise.all([
    searchParams,
    getExploreData(createServerSupabaseClient()),
    getRequestExplorerSession(),
  ]);

  if (!data) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-pink px-6 text-center">
        <h1 className="font-display text-3xl font-bold text-burg">
          No season is running right now
        </h1>
        <p className="max-w-md font-serif text-lg italic text-ink">
          The next café crawl hasn&apos;t opened yet. Check back soon.
        </p>
      </main>
    );
  }

  // `?route=<id>,…` from the concierge's Show route on map (AC 7.5).
  const routeIds = parseRouteParam(route);

  return (
    <ExploreView
      // A new route remounts the view, which clears any tag filters.
      key={routeIds?.join(",") ?? "explore"}
      data={data}
      session={session}
      routeOverlay={routeOverlayFor(routeIds, data.cafes)}
      // `?cafe=<id>` is where sign-in returns a check-in (AC 5.1).
      initialCafeId={typeof cafe === "string" ? cafe : undefined}
    />
  );
}
