// Organizer reads (Issue #9). Pass the user-scoped client from
// lib/supabase/server.ts: RLS (seasons_select_admin, cafes_select_admin) is
// what lets an ADMIN see DRAFT seasons and their cafés, so the service-role
// client is never needed here.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { Cafe, Season } from "@/lib/types/explore";

/** A season as the organizer sees it: the explorer `Season` plus its seed. */
export interface AdminSeason extends Season {
  /** Default `<NAME-SLUG(≤16)>-<YEAR>` (AC 1.5); locked once drawn. */
  publicSeed: string;
}

type Client = Pick<SupabaseClient<Database>, "from">;

const SEASON_COLUMNS =
  "id, name, theme, status, min_checkins, winner_count, public_seed, raffle_drawn_at, winners";
const CAFE_COLUMNS =
  "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at";

function fail(error: { code?: string; message: string }): never {
  throw new DatabaseError(error.code, error.message);
}

/** `winners` is a jsonb array of users.id; anything else reads as none. */
function winnerIds(value: Json | null): string[] {
  return Array.isArray(value) &&
    value.every((id): id is string => typeof id === "string")
    ? value
    : [];
}

/** Every season the caller can see, DRAFT included, newest first. */
export async function getAdminSeasons(client: Client): Promise<AdminSeason[]> {
  const { data, error } = await client
    .from("seasons")
    .select(SEASON_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) fail(error);

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    theme: row.theme,
    status: row.status,
    minCheckins: row.min_checkins,
    winnerCount: row.winner_count,
    publicSeed: row.public_seed,
    raffleDrawnAt: row.raffle_drawn_at,
    winners: winnerIds(row.winners),
  }));
}

/** Every café in a season, retired ones included, in stop order. */
export async function getSeasonCafes(
  client: Client,
  seasonId: string
): Promise<Cafe[]> {
  const { data, error } = await client
    .from("cafes")
    .select(CAFE_COLUMNS)
    .eq("season_id", seasonId)
    .order("sort_order", { ascending: true });
  if (error) fail(error);

  return (data ?? []).map((c) => ({
    id: c.id,
    seasonId: c.season_id,
    name: c.name,
    address: c.address,
    // numeric can arrive as a string; Leaflet needs numbers.
    latitude: Number(c.latitude),
    longitude: Number(c.longitude),
    tags: c.tags,
    sortOrder: c.sort_order,
    deletedAt: c.deleted_at,
  }));
}

/**
 * The season `/admin/cafes` manages: `?season=<id>` when it names a known
 * season, else the ACTIVE one, else the newest; null with no seasons.
 */
export function managedSeasonId(
  seasons: readonly AdminSeason[],
  param: string | string[] | undefined
): string | null {
  if (typeof param === "string" && seasons.some((s) => s.id === param)) {
    return param;
  }
  return (seasons.find((s) => s.status === "ACTIVE") ?? seasons[0])?.id ?? null;
}
