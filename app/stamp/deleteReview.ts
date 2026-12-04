// deleteReview logic for the STAMP archive (Issue #8, AC 6.3 / 6.4).
//
// Order: Clerk session (302) → Zod (400) → users row → owner check (403) →
// delete. Like createReview, every query runs on the user's own Clerk token,
// so RLS (reviews_delete_own) is the final authority: a delete that RLS
// filters out removes 0 rows and is reported as 403.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { signInRedirect } from "@/lib/auth/rbac";
import { DatabaseError } from "@/lib/reviews/createReview";
import { createSupabaseReviewStore } from "@/lib/reviews/supabaseReviewStore";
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

// The archive lives at /stamp; sign-in returns there.
const RETURN_PATH = "/stamp";

const INVALID = "That review couldn't be found.";
const FORBIDDEN = "You can only delete your own notes.";
const GONE = "That review has already been deleted.";
const FAILED = "Something went wrong. Please try again.";

// guid, not uuid: Postgres accepts any 8-4-4-4-12 hex id (see review.ts).
const deleteInput = z.object({ reviewId: z.guid() });

function defaultLogError(event: string, code: string | undefined): void {
  console.error(`[${event}] failed (code ${code ?? "unknown"})`);
}

export async function deleteReview(
  input: unknown,
  deps: DeleteReviewDeps
): Promise<DeleteReviewResult> {
  if (!(await deps.isSignedIn())) return signInRedirect(RETURN_PATH);

  const parsed = deleteInput.safeParse(input);
  if (!parsed.success) return { status: 400, formError: INVALID };
  const { reviewId } = parsed.data;
  const log = deps.logError ?? defaultLogError;

  let step = "deleteReview.store";
  try {
    const store = deps.getStore();

    step = "deleteReview.session";
    const session = await deps.getSession();
    if (!session) return signInRedirect(RETURN_PATH);

    step = "deleteReview.find";
    const review = await store.findReview(reviewId);
    if (!review) return { status: 404, formError: GONE };
    if (review.userId !== session.userId) {
      // A09: record the denial without ids or PII.
      log("deleteReview.forbidden", undefined);
      return { status: 403, formError: FORBIDDEN };
    }

    step = "deleteReview.delete";
    if ((await store.deleteReview(reviewId)) === 0) {
      log("deleteReview.forbidden", undefined);
      return { status: 403, formError: FORBIDDEN };
    }

    step = "deleteReview.recount";
    const remaining = await store.listOwnCafeIds(
      session.userId,
      review.seasonId
    );
    return { status: 200, reviewId, uniqueCafes: new Set(remaining).size };
  } catch (error) {
    const code = error instanceof DatabaseError ? error.code : undefined;
    log(step, code);
    if (code === "42501") return { status: 403, formError: FORBIDDEN };
    return { status: 500, formError: FAILED };
  }
}

function fail(error: { code?: string; message: string }): never {
  throw new DatabaseError(error.code, error.message);
}

/** DeleteReviewStore on a user-scoped client; never the admin client. */
export function createSupabaseDeleteStore(
  client: Pick<SupabaseClient<Database>, "from">
): DeleteReviewStore {
  return {
    async findReview(reviewId) {
      const { data, error } = await client
        .from("reviews")
        .select("user_id, season_id")
        .eq("id", reviewId)
        .maybeSingle();
      if (error) fail(error);
      return data ? { userId: data.user_id, seasonId: data.season_id } : null;
    },

    async deleteReview(reviewId) {
      const { data, error } = await client
        .from("reviews")
        .delete()
        .eq("id", reviewId)
        .select("id");
      if (error) fail(error);
      return data?.length ?? 0;
    },

    listOwnCafeIds: (userId, seasonId) =>
      createSupabaseReviewStore(client).listOwnCafeIds(userId, seasonId),
  };
}
