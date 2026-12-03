"use server";
// deleteReview Server Action (Issue #8). Wiring only: the logic and its
// tests live in app/stamp/deleteReview.ts.
import type { DeleteReviewResult } from "@/app/stamp/deleteReview";

export async function deleteReviewAction(
  input: unknown
): Promise<DeleteReviewResult> {
  void input;
  throw new Error("deleteReviewAction: not implemented");
}
