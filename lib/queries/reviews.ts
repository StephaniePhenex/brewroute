// STAMP view data (Issue #8): every published season, café and review, for
// the Coffee Passport and the season-filtered review archive. Pass the
// user-scoped client (createServerSupabaseClient): RLS lets anon and
// authenticated read all of it, and keeps soft-deleted cafés readable so the
// archive can label their reviews "(retired)" (AC 2.6).
import type { SupabaseClient } from "@supabase/supabase-js";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { Cafe, Review, Season } from "@/lib/types/explore";

type Client = Pick<SupabaseClient<Database>, "from">;

export interface StampData {
  /** Published seasons (never DRAFT), newest first. */
  seasons: Season[];
  /** The ACTIVE season, or null between seasons. */
  activeSeason: Season | null;
  /** Every published café, retired ones included (AC 2.6). */
  cafes: Cafe[];
  /** Every review in a published season, newest first. */
  reviews: Review[];
}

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

export async function getStampData(client: Client): Promise<StampData> {
  // Admins can see DRAFT seasons through RLS; the archive never lists them.
  const [seasonsResult, cafesResult, reviewsResult] = await Promise.all([
    client
      .from("seasons")
      .select(SEASON_COLUMNS)
      .neq("status", "DRAFT")
      .order("created_at", { ascending: false }),
    client.from("cafes").select(CAFE_COLUMNS),
    client
      .from("reviews")
      .select(REVIEW_COLUMNS)
      .order("created_at", { ascending: false }),
  ]);
  if (seasonsResult.error) fail(seasonsResult.error);
  if (cafesResult.error) fail(cafesResult.error);
  if (reviewsResult.error) fail(reviewsResult.error);

  const seasons: Season[] = (seasonsResult.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    theme: s.theme,
    status: s.status,
    minCheckins: s.min_checkins,
    winnerCount: s.winner_count,
    raffleDrawnAt: s.raffle_drawn_at,
    winners: winnerIds(s.winners),
  }));

  // RLS shows admins DRAFT-season cafés and reviews too; keep only rows whose
  // season the query above returned.
  const published = new Set(seasons.map((s) => s.id));

  const cafes: Cafe[] = (cafesResult.data ?? [])
    .filter((c) => published.has(c.season_id))
    .map((c) => ({
      id: c.id,
      seasonId: c.season_id,
      name: c.name,
      address: c.address,
      // numeric can arrive as a string.
      latitude: Number(c.latitude),
      longitude: Number(c.longitude),
      tags: c.tags,
      sortOrder: c.sort_order,
      deletedAt: c.deleted_at,
    }));

  const reviews: Review[] = (reviewsResult.data ?? [])
    .filter((r) => published.has(r.season_id))
    .map((r) => ({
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

  return {
    seasons,
    activeSeason: seasons.find((s) => s.status === "ACTIVE") ?? null,
    cafes,
    reviews,
  };
}
