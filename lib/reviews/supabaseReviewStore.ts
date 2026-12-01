// ReviewStore on a user-scoped Supabase client (lib/supabase/server.ts
// createServerSupabaseClient). Never pass the admin client: these queries
// rely on RLS, and insertReview leaves user_id to its column default,
// private.current_user_id(), so the row always belongs to the token's user.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { DatabaseError, type ReviewStore } from "./createReview";

interface PostgrestErrorLike {
  code?: string;
  message: string;
}

function fail(error: PostgrestErrorLike): never {
  throw new DatabaseError(error.code, error.message);
}

export function createSupabaseReviewStore(
  client: Pick<SupabaseClient<Database>, "from">
): ReviewStore {
  return {
    async findLiveCafe(cafeId) {
      const { data, error } = await client
        .from("active_cafes")
        .select("id, season_id")
        .eq("id", cafeId)
        .maybeSingle();
      if (error) fail(error);
      return data ? { id: data.id, seasonId: data.season_id } : null;
    },

    async listOwnCafeIds(userId, seasonId) {
      const { data, error } = await client
        .from("reviews")
        .select("cafe_id")
        .eq("user_id", userId)
        .eq("season_id", seasonId);
      if (error) fail(error);
      return (data ?? []).map((row) => row.cafe_id);
    },

    async insertReview(row) {
      const { data, error } = await client
        .from("reviews")
        .insert({
          cafe_id: row.cafeId,
          season_id: row.seasonId,
          coffee_quality: row.coffeeQuality,
          ambiance: row.ambiance,
          workspace_friendliness: row.workspaceFriendliness,
          note: row.note,
        })
        .select("id, user_id, created_at")
        .single();
      if (error) fail(error);
      return { id: data.id, userId: data.user_id, createdAt: data.created_at };
    },
  };
}
