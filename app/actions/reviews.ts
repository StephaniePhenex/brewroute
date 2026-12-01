"use server";
// createReview Server Action (Issue #7). Wiring only: the logic and its
// tests live in lib/reviews/createReview.ts. Every query uses the caller's
// Clerk token (createServerSupabaseClient), never the service key, so RLS
// decides what is written.
//
// The drawer calls `createReviewAction(input)` and handles the result:
//   302 → location.assign(result.location)
//   400 → result.fieldErrors / result.formError inline
//   201 → stamp animation when result.firstStamp, counter from uniqueCafes
//   403 / 500 → result.formError
import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
} from "@/lib/auth/session";
import {
  createReview,
  type CreateReviewResult,
} from "@/lib/reviews/createReview";
import { createSupabaseReviewStore } from "@/lib/reviews/supabaseReviewStore";
import {
  createServerSupabaseClient,
  type ServerSupabaseClient,
} from "@/lib/supabase/server";

export async function createReviewAction(
  input: unknown
): Promise<CreateReviewResult> {
  // Created on first use: createReview builds the store only after the
  // sign-in check and validation, and getSession runs after the store.
  let client: ServerSupabaseClient | undefined;
  const supabase = () => (client ??= createServerSupabaseClient());

  const result = await createReview(input, {
    isSignedIn: async () => (await auth()).userId !== null,
    getSession: () =>
      getExplorerSession({
        getClerkUserId: async () => (await auth()).userId,
        getDisplayName: async () =>
          displayNameFromClerkUser(await currentUser()),
        ensureUser: (name) => supabaseEnsureUser(supabase())(name),
      }),
    getStore: () => createSupabaseReviewStore(supabase()),
  });

  if (result.status === 201) revalidatePath("/");
  return result;
}
