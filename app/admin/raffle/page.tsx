import { AdminMasthead } from "@/components/admin/AdminMasthead";
import {
  previewRaffle,
  runRaffle,
  updateRaffleConfig,
  verifyRaffle,
} from "@/app/admin/raffle/actions";
import {
  RaffleDashboard,
  type RaffleDeskActions,
} from "@/app/admin/raffle/RaffleDashboard";
import { getRequestRaffleActions } from "@/app/admin/raffle/requestRaffle";
import {
  getAdminSeasons,
  getSeasonCafes,
  managedSeasonId,
} from "@/lib/queries/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

// Server Action references; each re-checks the session and users.role.
const DESK_ACTIONS: RaffleDeskActions = {
  previewRaffle,
  runRaffle,
  verifyRaffle,
  updateRaffleConfig,
};

interface RafflePageProps {
  searchParams: Promise<{ season?: string | string[] }>;
}

/** /admin/raffle — RAFFLE: seed config, draw and audit (Issue #12). */
export default async function AdminRafflePage({
  searchParams,
}: RafflePageProps) {
  // app/admin/layout.tsx already gated ADMIN; the desk read re-checks it.
  const client = createServerSupabaseClient();
  const [{ season }, seasons] = await Promise.all([
    searchParams,
    getAdminSeasons(client),
  ]);
  const seasonId = managedSeasonId(seasons, season);

  const [cafes, result] = seasonId
    ? await Promise.all([
        getSeasonCafes(client, seasonId),
        getRequestRaffleActions().getDashboard(seasonId),
      ])
    : [[], null];
  const live = cafes.filter((c) => c.deletedAt === null).length;

  return (
    <>
      <AdminMasthead active="RAFFLE" curatedStops={live} />
      <RaffleDashboard
        key={seasonId ?? "none"}
        seasons={seasons}
        dashboard={result?.status === 200 ? result.dashboard : null}
        actions={DESK_ACTIONS}
      />
    </>
  );
}
