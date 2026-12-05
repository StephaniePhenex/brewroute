import Link from "next/link";
import { AdminMasthead } from "@/components/admin/AdminMasthead";
import { AdminStreetscape } from "@/components/admin/AdminStreetscape";
import { getExploreData } from "@/lib/queries/explore";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

/** /admin — STREETSCAPE: the ACTIVE season in full colour (AC 2.9). */
export default async function AdminStreetscapePage() {
  const data = await getExploreData(createServerSupabaseClient());

  if (!data) {
    return (
      <>
        <AdminMasthead active="STREETSCAPE" curatedStops={0} />
        <main className="flex flex-col items-center gap-4 bg-paper px-6 py-20 text-center">
          <h2 className="font-display text-3xl font-bold text-burg">
            No season is active
          </h2>
          <p className="max-w-md font-serif text-lg italic text-ink">
            Create a seasonal theme and set it active to open the street.
          </p>
          <Link
            href="/admin/cafes"
            className="awa-btn bg-burg px-4 py-2 font-label text-sm font-semibold tracking-[0.12em] text-pink"
          >
            Manage seasons
          </Link>
        </main>
      </>
    );
  }

  return <AdminStreetscape data={data} />;
}
