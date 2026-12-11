// Supabase adapters for the raffle desk (Issue #12).
//
// Reads and the config UPDATE use the caller's user-scoped client, so RLS
// (seasons_select_admin, seasons_update_admin) applies. Only `finalize` uses
// the server-only service-role client, because pool_snapshot, winners and
// raffle_drawn_at are not writable by `authenticated` (ARCHITECTURE §2,
// migration 20261122000400). It runs after the ADMIN check, writes one row
// once, and the seasons_raffle_lock trigger (PT409) makes the draw final.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type {
  RaffleReader,
  RaffleWriter,
} from "@/app/admin/raffle/raffleActions";

type Client = Pick<SupabaseClient<Database>, "from">;

/** PostgREST's default max-rows; reviews are read in pages of this size. */
export const REVIEW_PAGE_SIZE = 1000;

export function createSupabaseRaffleReader(_client: Client): RaffleReader {
  throw new Error("not implemented");
}

export function createSupabaseRaffleWriter(
  _userClient: Client,
  _serviceClient: () => Client
): RaffleWriter {
  throw new Error("not implemented");
}
