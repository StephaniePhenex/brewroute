// Live EXPLORE data for the ACTIVE season (Issue #7), replacing
// MOCK_EXPLORE_DATA. Pass the user-scoped client from
// lib/supabase/server.ts (createServerSupabaseClient): every read here is
// allowed to anon and authenticated by RLS, so signed-out visitors work, and
// the service-role client is never needed.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { Cafe, ExploreData, Review, Season } from "@/lib/types/explore";

/** Season plus the raffle fields AC 5.6 needs (until `Season` has them). */
export interface LiveSeason extends Season {
  /** ISO timestamp once the raffle is finalized, else null. */
  raffleDrawnAt: string | null;
  /** Winning users.id values in draw order; empty until drawn. */
  winners: string[];
}

export interface LiveExploreData extends ExploreData {
  season: LiveSeason;
}

type Client = Pick<SupabaseClient<Database>, "from">;

const SEASON_COLUMNS =
  "id, name, theme, status, min_checkins, winner_count, raffle_drawn_at, winners";
const CAFE_COLUMNS =
  "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at";
const REVIEW_COLUMNS =
  "id, user_id, cafe_id, season_id, coffee_quality, ambiance, workspace_friendliness, note, created_at, users(display_name)";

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

/**
 * The ACTIVE season, its live cafés (`active_cafes`, stop order) and all of
 * its reviews newest first. Reviews of retired cafés are included because
 * raffle eligibility counts them (AC 3.1); the UI filters live stops itself.
 * Returns null when no season is ACTIVE.
 */
export async function getExploreData(
  client: Client
): Promise<LiveExploreData | null> {
  const seasonResult = await client
    .from("seasons")
    .select(SEASON_COLUMNS)
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (seasonResult.error) fail(seasonResult.error);
  const row = seasonResult.data;
  if (!row) return null;

  const [cafesResult, reviewsResult] = await Promise.all([
    client
      .from("active_cafes")
      .select(CAFE_COLUMNS)
      .eq("season_id", row.id)
      .order("sort_order", { ascending: true }),
    client
      .from("reviews")
      .select(REVIEW_COLUMNS)
      .eq("season_id", row.id)
      .order("created_at", { ascending: false }),
  ]);
  if (cafesResult.error) fail(cafesResult.error);
  if (reviewsResult.error) fail(reviewsResult.error);

  const season: LiveSeason = {
    id: row.id,
    name: row.name,
    theme: row.theme,
    status: row.status,
    minCheckins: row.min_checkins,
    winnerCount: row.winner_count,
    raffleDrawnAt: row.raffle_drawn_at,
    winners: winnerIds(row.winners),
  };

  const cafes: Cafe[] = (cafesResult.data ?? []).map((c) => ({
    id: c.id,
    seasonId: c.season_id,
    name: c.name,
    address: c.address,
    // numeric can arrive as a string; Leaflet and Haversine need numbers.
    latitude: Number(c.latitude),
    longitude: Number(c.longitude),
    tags: c.tags,
    sortOrder: c.sort_order,
    deletedAt: c.deleted_at,
  }));

  const reviews: Review[] = (reviewsResult.data ?? []).map((r) => ({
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

  return { season, cafes, reviews };
}
