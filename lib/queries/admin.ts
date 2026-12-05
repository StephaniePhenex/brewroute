// Organizer reads (Issue #9). Pass the user-scoped client from
// lib/supabase/server.ts: RLS (seasons_select_admin, cafes_select_admin) is
// what lets an ADMIN see DRAFT seasons and their cafés, so the service-role
// client is never needed here.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Cafe, Season } from "@/lib/types/explore";

/** A season as the organizer sees it: the explorer `Season` plus its seed. */
export interface AdminSeason extends Season {
  /** Default `<NAME-SLUG(≤16)>-<YEAR>` (AC 1.5); locked once drawn. */
  publicSeed: string;
}

type Client = Pick<SupabaseClient<Database>, "from">;

/** Every season the caller can see, DRAFT included, newest first. */
export async function getAdminSeasons(client: Client): Promise<AdminSeason[]> {
  void client;
  throw new Error("getAdminSeasons: not implemented");
}

/** Every café in a season, retired ones included, in stop order. */
export async function getSeasonCafes(
  client: Client,
  seasonId: string
): Promise<Cafe[]> {
  void [client, seasonId];
  throw new Error("getSeasonCafes: not implemented");
}

/**
 * The season `/admin/cafes` manages: `?season=<id>` when it names a known
 * season, else the ACTIVE one, else the newest; null with no seasons.
 */
export function managedSeasonId(
  seasons: readonly AdminSeason[],
  param: string | string[] | undefined
): string | null {
  void [seasons, param];
  throw new Error("managedSeasonId: not implemented");
}
