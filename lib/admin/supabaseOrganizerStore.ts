// Supabase adapter for OrganizerStore (Issue #9). Pass the user-scoped
// client (lib/supabase/server.ts createServerSupabaseClient): RLS lets only
// private.is_admin() insert or update seasons and cafés, and seasons.status is
// never written here — activation goes through public.activate_season (ADR-2).
// There is no delete: Remove and Restore only change deleted_at (ADR-3).
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CafeFieldsRow,
  NewCafeRow,
  NewSeasonRow,
  OrganizerStore,
} from "@/lib/admin/organizer";
import type { AdminSeason } from "@/lib/queries/admin";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { Cafe } from "@/lib/types/explore";

type Client = Pick<SupabaseClient<Database>, "from" | "rpc">;
type SeasonRow = Database["public"]["Tables"]["seasons"]["Row"];
type CafeRow = Database["public"]["Tables"]["cafes"]["Row"];

// Same columns and mapping as lib/queries/admin.ts, so a row written here
// matches what the page reads.
const SEASON_COLUMNS =
  "id, name, theme, status, min_checkins, winner_count, public_seed, raffle_drawn_at, winners";
const CAFE_COLUMNS =
  "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at";

function fail(error: { code?: string; message: string }): never {
  throw new DatabaseError(error.code, error.message);
}

function winnerIds(value: Json | null): string[] {
  return Array.isArray(value) &&
    value.every((id): id is string => typeof id === "string")
    ? value
    : [];
}

function toSeason(
  row: Pick<
    SeasonRow,
    | "id"
    | "name"
    | "theme"
    | "status"
    | "min_checkins"
    | "winner_count"
    | "public_seed"
    | "raffle_drawn_at"
    | "winners"
  >
): AdminSeason {
  return {
    id: row.id,
    name: row.name,
    theme: row.theme,
    status: row.status,
    minCheckins: row.min_checkins,
    winnerCount: row.winner_count,
    publicSeed: row.public_seed,
    raffleDrawnAt: row.raffle_drawn_at,
    winners: winnerIds(row.winners),
  };
}

function toCafe(
  row: Pick<
    CafeRow,
    | "id"
    | "season_id"
    | "name"
    | "address"
    | "latitude"
    | "longitude"
    | "tags"
    | "sort_order"
    | "deleted_at"
  >
): Cafe {
  return {
    id: row.id,
    seasonId: row.season_id,
    name: row.name,
    address: row.address,
    // numeric can arrive as a string; Leaflet needs numbers.
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    tags: row.tags,
    sortOrder: row.sort_order,
    deletedAt: row.deleted_at,
  };
}

export function createSupabaseOrganizerStore(client: Client): OrganizerStore {
  return {
    async insertSeason(row: NewSeasonRow) {
      const { data, error } = await client
        .from("seasons")
        .insert(row)
        .select(SEASON_COLUMNS)
        .single();
      if (error) fail(error);
      return toSeason(data);
    },

    async getSeason(seasonId) {
      const { data, error } = await client
        .from("seasons")
        .select(SEASON_COLUMNS)
        .eq("id", seasonId)
        .maybeSingle();
      if (error) fail(error);
      return data ? toSeason(data) : null;
    },

    async activateSeason(seasonId) {
      const { error } = await client.rpc("activate_season", {
        p_season_id: seasonId,
      });
      if (error) fail(error);
    },

    async maxSortOrder(seasonId) {
      // cafes, not active_cafes: retired rows keep their stop number and the
      // (season_id, sort_order) key still covers them.
      const { data, error } = await client
        .from("cafes")
        .select("sort_order")
        .eq("season_id", seasonId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) fail(error);
      return data ? data.sort_order : null;
    },

    async insertCafe(row: NewCafeRow) {
      const { data, error } = await client
        .from("cafes")
        .insert(row)
        .select(CAFE_COLUMNS)
        .single();
      if (error) fail(error);
      return toCafe(data);
    },

    async updateLiveCafe(cafeId, fields: CafeFieldsRow) {
      const { data, error } = await client
        .from("cafes")
        .update(fields)
        .eq("id", cafeId)
        .is("deleted_at", null)
        .select(CAFE_COLUMNS)
        .maybeSingle();
      if (error) fail(error);
      return data ? toCafe(data) : null;
    },

    async setDeletedAt(cafeId, deletedAt) {
      const query = client
        .from("cafes")
        .update({ deleted_at: deletedAt })
        .eq("id", cafeId);
      const guarded =
        deletedAt === null
          ? query.not("deleted_at", "is", null)
          : query.is("deleted_at", null);
      const { data, error } = await guarded.select(CAFE_COLUMNS).maybeSingle();
      if (error) fail(error);
      return data ? toCafe(data) : null;
    },

    async getCafe(cafeId) {
      const { data, error } = await client
        .from("cafes")
        .select(CAFE_COLUMNS)
        .eq("id", cafeId)
        .maybeSingle();
      if (error) fail(error);
      return data ? toCafe(data) : null;
    },
  };
}
