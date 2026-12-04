"use server";
// deleteReview Server Action (Issue #8). Wiring only: the logic and its
// tests live in app/stamp/deleteReview.ts. Every query uses the caller's
// Clerk token (createServerSupabaseClient), never the service key, so RLS
// decides what is deleted.
//
// The archive calls `deleteReviewAction({ reviewId })` and handles the result:
//   302 → location.assign(result.location)
//   200 → drop the row; stamps and eligibility recompute from what's left
//   400 / 403 / 404 / 500 → result.formError on that row
import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import {
  createSupabaseDeleteStore,
  deleteReview,
  type DeleteReviewResult,
} from "@/app/stamp/deleteReview";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
} from "@/lib/auth/session";
import {
  createServerSupabaseClient,
  type ServerSupabaseClient,
} from "@/lib/supabase/server";

export async function deleteReviewAction(
  input: unknown
): Promise<DeleteReviewResult> {
  let client: ServerSupabaseClient | undefined;
  const supabase = () => (client ??= createServerSupabaseClient());

  const result = await deleteReview(input, {
    isSignedIn: async () => (await auth()).userId !== null,
    getSession: () =>
      getExplorerSession({
        getClerkUserId: async () => (await auth()).userId,
        getDisplayName: async () =>
          displayNameFromClerkUser(await currentUser()),
        ensureUser: (name) => supabaseEnsureUser(supabase())(name),
      }),
    getStore: () => createSupabaseDeleteStore(supabase()),
  });

  if (result.status === 200) {
    revalidatePath("/stamp");
    revalidatePath("/");
  }
  return result;
}
