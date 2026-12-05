import { CafesAdmin } from "@/components/admin/CafesAdmin";
import {
  getAdminSeasons,
  getSeasonCafes,
  managedSeasonId,
} from "@/lib/queries/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

interface CafesPageProps {
  searchParams: Promise<{ season?: string | string[] }>;
}

/** /admin/cafes — CAFÉS: the managed season (`?season=<id>`) and its cafés. */
export default async function AdminCafesPage({ searchParams }: CafesPageProps) {
  // User-scoped client: RLS lets an ADMIN read DRAFT seasons and retired cafés.
  const client = createServerSupabaseClient();
  const [{ season }, seasons] = await Promise.all([
    searchParams,
    getAdminSeasons(client),
  ]);
  const managedId = managedSeasonId(seasons, season);
  const cafes = managedId ? await getSeasonCafes(client, managedId) : [];

  // Keyed so switching ?season= remounts with that season's data.
  return (
    <CafesAdmin
      key={managedId ?? "none"}
      seasons={seasons}
      managedSeasonId={managedId}
      cafes={cafes}
    />
  );
}
