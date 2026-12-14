// ConciergeDataSource on a user-scoped Supabase client (lib/supabase/server.ts
// createServerSupabaseClient). Read-only: the concierge tools only SELECT
// from active_cafes, reviews and seasons, all of which RLS already allows the
// caller to read (A10). Never pass the admin client. The one write is
// consume_rate_limit (Issue #31), which takes identity from the token only.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database } from "@/lib/supabase/database.types";
import type { RateLimitVerdict } from "./planRoute";
import type { ConciergeDataSource } from "./tools";

type Client = Pick<SupabaseClient<Database>, "from">;
type RpcClient = Pick<SupabaseClient<Database>, "rpc">;

/** Limits live in private.rate_limit_buckets: 10 plans per user per 600 s. */
export const CONCIERGE_RATE_LIMIT_BUCKET = "concierge_plan";

const CAFE_COLUMNS =
  "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at";
// Only what scoring and citations need; no user ids or display names.
const REVIEW_COLUMNS =
  "cafe_id, note, created_at, coffee_quality, ambiance, workspace_friendliness";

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

/**
 * Spends one concierge plan for the caller. Raises 42501 when the caller has
 * no users row, so ensure it first.
 */
export async function consumeConciergeRateLimit(
  client: RpcClient
): Promise<RateLimitVerdict> {
  const { data, error } = await client.rpc("consume_rate_limit", {
    p_bucket: CONCIERGE_RATE_LIMIT_BUCKET,
  });
  if (error) fail(error);
  const row = data?.[0];
  if (!row) fail({ message: "consume_rate_limit returned no row" });
  return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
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
        cafeId: r.cafe_id,
        note: r.note,
        createdAt: r.created_at,
        coffeeQuality: r.coffee_quality,
        ambiance: r.ambiance,
        workspaceFriendliness: r.workspace_friendliness,
      }));
    },
  };
}
