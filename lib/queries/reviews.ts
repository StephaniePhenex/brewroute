// STAMP view data (Issue #8): every published season, café and review, for
// the Coffee Passport and the season-filtered review archive.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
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

export async function getStampData(client: Client): Promise<StampData> {
  void client;
  throw new Error("getStampData: not implemented");
}
