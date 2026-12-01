// RED stub (Issue #7): signatures only; implemented in the next commit.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ReviewStore } from "./createReview";

export function createSupabaseReviewStore(
  _client: Pick<SupabaseClient<Database>, "from">
): ReviewStore {
  throw new Error("not implemented");
}
