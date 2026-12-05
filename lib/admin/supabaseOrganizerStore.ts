// Supabase adapter for OrganizerStore (Issue #9). Stub for the RED commit.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { OrganizerStore } from "@/lib/admin/organizer";
import type { Database } from "@/lib/supabase/database.types";

export function createSupabaseOrganizerStore(
  _client: Pick<SupabaseClient<Database>, "from" | "rpc">
): OrganizerStore {
  throw new Error("Not implemented");
}
