// ConciergeDataSource on a user-scoped Supabase client (lib/supabase/server.ts
// createServerSupabaseClient). Read-only: the concierge tools only SELECT
// from active_cafes, reviews and seasons, all of which RLS already allows the
// caller to read (A10). Never pass the admin client.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database } from "@/lib/supabase/database.types";
import type { ConciergeDataSource } from "./tools";

type Client = Pick<SupabaseClient<Database>, "from">;

const CAFE_COLUMNS =
  "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at";
const REVIEW_COLUMNS =
  "id, user_id, cafe_id, season_id, coffee_quality, ambiance, workspace_friendliness, note, created_at, users(display_name)";

function fail(error: { code?: string; message: string }): never {
  throw new DatabaseError(error.code, error.message);
}

/** The ACTIVE season's id, or null when none is running. */
export async function getActiveSeasonId(
  client: Client
): Promise<string | null> {
  const { data, error } = await client
    .from("seasons")
    .select("id")
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (error) fail(error);
  return data?.id ?? null;
}

export function createSupabaseConciergeSource(
  client: Client
): ConciergeDataSource {
  return {
    async listLiveCafes(seasonId) {
      const { data, error } = await client
        .from("active_cafes")
        .select(CAFE_COLUMNS)
        .eq("season_id", seasonId)
        .order("sort_order", { ascending: true });
      if (error) fail(error);
      return (data ?? []).map((c) => ({
        id: c.id,
        seasonId: c.season_id,
        name: c.name,
        address: c.address,
        // numeric can arrive as a string; Haversine needs numbers.
        latitude: Number(c.latitude),
        longitude: Number(c.longitude),
        tags: c.tags,
        sortOrder: c.sort_order,
        deletedAt: c.deleted_at,
      }));
    },

    async listReviews(cafeIds) {
      const { data, error } = await client
        .from("reviews")
        .select(REVIEW_COLUMNS)
        .in("cafe_id", [...cafeIds])
        .order("created_at", { ascending: false });
      if (error) fail(error);
      return (data ?? []).map((r) => ({
        id: r.id,
        userId: r.user_id,
        cafeId: r.cafe_id,
        seasonId: r.season_id,
        coffeeQuality: r.coffee_quality,
        ambiance: r.ambiance,
        workspaceFriendliness: r.workspace_friendliness,
        note: r.note,
        createdAt: r.created_at,
        authorName: r.users?.display_name ?? "Explorer",
      }));
    },
  };
}
