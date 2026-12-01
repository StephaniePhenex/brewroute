// RED stub (Issue #7): signatures only; implemented in the next commit.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ExploreData, Season } from "@/lib/types/explore";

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

export async function getExploreData(
  _client: Pick<SupabaseClient<Database>, "from">
): Promise<LiveExploreData | null> {
  throw new Error("not implemented");
}
