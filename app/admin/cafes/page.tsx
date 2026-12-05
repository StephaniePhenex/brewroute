import {
  createCafe,
  restoreCafe,
  softDeleteCafe,
  updateCafe,
} from "@/app/admin/actions/cafes";
import { createSeason, setActiveSeason } from "@/app/admin/actions/seasons";
import { CafesAdmin } from "@/components/admin/CafesAdmin";
import type { AdminActions } from "@/components/admin/contracts";
import {
  getAdminSeasons,
  getSeasonCafes,
  managedSeasonId,
} from "@/lib/queries/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

// Server Action references serialize to the client component; each one
// re-checks the session and users.role on the server (AC 1.1).
const ORGANIZER_ACTIONS: AdminActions = {
  createSeason,
  setActiveSeason,
  createCafe,
  updateCafe,
  softDeleteCafe,
  restoreCafe,
};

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
      actions={ORGANIZER_ACTIONS}
    />
  );
}
