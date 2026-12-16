// Supabase adapters for the raffle desk (Issue #12).
//
// Reads and the config UPDATE use the caller's user-scoped client, so RLS
// (seasons_select_admin, seasons_update_admin) applies. Only `finalize` uses
// the server-only service-role client, because pool_snapshot, winners and
// raffle_drawn_at are not writable by `authenticated` (ARCHITECTURE §2,
// migration 20261122000400). It runs after the ADMIN check, writes one row
// once, and the seasons_raffle_lock trigger (PT409) makes the draw final.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { SeasonStatus } from "@/lib/types/explore";
import type { RaffleSeason, ReviewRow } from "@/app/admin/raffle/raffle";
import type {
  RaffleReader,
  RaffleWriter,
} from "@/app/admin/raffle/raffleActions";

type Client = Pick<SupabaseClient<Database>, "from">;

/** PostgREST's default max-rows; reviews are read in pages of this size. */
export const REVIEW_PAGE_SIZE = 1000;

const SEASON_COLUMNS =
  "id, name, status, min_checkins, winner_count, public_seed, raffle_drawn_at, pool_snapshot, winners";

interface SeasonRow {
  id: string;
  name: string;
  status: SeasonStatus;
  min_checkins: number;
  winner_count: number;
  public_seed: string;
  raffle_drawn_at: string | null;
  pool_snapshot: Json | null;
  winners: Json | null;
}

function fail(error: { code?: string; message: string }): never {
  throw new DatabaseError(error.code, error.message);
}

/** jsonb array of users.id; anything else reads as empty. */
function ids(value: Json | null): string[] {
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string")
    : [];
}

function toSeason(row: SeasonRow): RaffleSeason {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    minCheckins: row.min_checkins,
    winnerCount: row.winner_count,
    publicSeed: row.public_seed,
    raffleDrawnAt: row.raffle_drawn_at,
    poolSnapshot: ids(row.pool_snapshot),
    winners: ids(row.winners),
  };
}

export function createSupabaseRaffleReader(client: Client): RaffleReader {
  return {
    async getSeason(seasonId) {
      const { data, error } = await client
        .from("seasons")
        .select(SEASON_COLUMNS)
        .eq("id", seasonId)
        .maybeSingle();
      if (error) fail(error);
      return data ? toSeason(data as SeasonRow) : null;
    },

    async listSeasonReviews(seasonId) {
      const rows: ReviewRow[] = [];
      for (let from = 0; ; from += REVIEW_PAGE_SIZE) {
        const { data, error } = await client
          .from("reviews")
          .select("user_id, cafe_id")
          .eq("season_id", seasonId)
          .order("id", { ascending: true })
          .range(from, from + REVIEW_PAGE_SIZE - 1);
        if (error) fail(error);
        const page = data ?? [];
        for (const r of page)
          rows.push({ userId: r.user_id, cafeId: r.cafe_id });
        if (page.length < REVIEW_PAGE_SIZE) return rows;
      }
    },

    async listDisplayNames(userIds) {
      if (userIds.length === 0) return new Map();
      const { data, error } = await client
        .from("users")
        .select("id, display_name")
        .in("id", [...userIds]);
      if (error) fail(error);
      return new Map((data ?? []).map((u) => [u.id, u.display_name]));
    },
  };
}

export function createSupabaseRaffleWriter(
  userClient: Client,
  serviceClient: () => Client
): RaffleWriter {
  return {
    async saveConfig(seasonId, config) {
      const { data, error } = await userClient
        .from("seasons")
        .update({
          min_checkins: config.minCheckins,
          winner_count: config.winnerCount,
          public_seed: config.publicSeed,
        })
        .eq("id", seasonId)
        .select(SEASON_COLUMNS)
        .maybeSingle();
      if (error) fail(error);
      return data ? toSeason(data as SeasonRow) : null;
    },

    async finalize(seasonId, result, drawnWith) {
      // Conditional on raffle_drawn_at IS NULL: a second, concurrent run
      // waits on the row lock, re-checks the filter and updates 0 rows.
      // Optimistic concurrency: it also matches the configuration the draw
      // was computed from, so a config saved after the read updates 0 rows
      // instead of publishing winners drawn with the old seed or counts.
      const { data, error } = await serviceClient()
        .from("seasons")
        .update({
          pool_snapshot: result.poolSnapshot,
          winners: result.winners,
          raffle_drawn_at: result.drawnAt,
        })
        .eq("id", seasonId)
        .is("raffle_drawn_at", null)
        .eq("min_checkins", drawnWith.minCheckins)
        .eq("winner_count", drawnWith.winnerCount)
        .eq("public_seed", drawnWith.publicSeed)
        .select("id");
      if (error) fail(error);
      return (data ?? []).length === 1;
    },
  };
}
