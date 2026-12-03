// deleteReview logic for the STAMP archive (Issue #8, AC 6.3 / 6.4).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ExplorerSession } from "@/lib/types/explore";

export interface StoredReview {
  userId: string;
  seasonId: string;
}

/** Data access for deletes. Implementations must use the user's token. */
export interface DeleteReviewStore {
  findReview(reviewId: string): Promise<StoredReview | null>;
  /** Deletes the row if RLS allows it; returns how many rows went. */
  deleteReview(reviewId: string): Promise<number>;
  /** Café ids the user has reviewed in the season, retired ones included. */
  listOwnCafeIds(userId: string, seasonId: string): Promise<string[]>;
}

export interface DeleteReviewDeps {
  isSignedIn(): Promise<boolean>;
  getSession(): Promise<ExplorerSession | null>;
  getStore(): DeleteReviewStore;
  /** Server-side log; receives only an event name and code. */
  logError?(event: string, code: string | undefined): void;
}

export type DeleteReviewResult =
  | { status: 302; location: string }
  | {
      status: 200;
      reviewId: string;
      /** Unique cafés still reviewed that season (AC 3.1 eligibility). */
      uniqueCafes: number;
    }
  | { status: 400 | 403 | 404 | 500; formError: string };

export async function deleteReview(
  input: unknown,
  deps: DeleteReviewDeps
): Promise<DeleteReviewResult> {
  void [input, deps];
  throw new Error("deleteReview: not implemented");
}

export function createSupabaseDeleteStore(
  client: Pick<SupabaseClient<Database>, "from">
): DeleteReviewStore {
  void client;
  throw new Error("createSupabaseDeleteStore: not implemented");
}
