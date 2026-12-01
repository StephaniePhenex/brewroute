// RED stub (Issue #7): signatures only; implemented in the next commit.
import type { Review, ExplorerSession } from "@/lib/types/explore";
import type { ReviewFieldErrors } from "@/lib/validations/review";

export interface LiveCafe {
  id: string;
  seasonId: string;
}

export interface NewReviewRow {
  cafeId: string;
  seasonId: string;
  coffeeQuality: number;
  ambiance: number;
  workspaceFriendliness: number;
  note: string;
}

export interface InsertedReview {
  id: string;
  userId: string;
  createdAt: string;
}

/** Data access for check-ins. Implementations must use the user's token. */
export interface ReviewStore {
  /** The café if it is live in the ACTIVE season (`active_cafes`), else null. */
  findLiveCafe(cafeId: string): Promise<LiveCafe | null>;
  /** Café ids the user has reviewed in the season, retired ones included. */
  listOwnCafeIds(userId: string, seasonId: string): Promise<string[]>;
  insertReview(row: NewReviewRow): Promise<InsertedReview>;
}

/** A database error with its Postgres / PostgREST code. */
export class DatabaseError extends Error {
  constructor(
    readonly code: string | undefined,
    message: string
  ) {
    super(message);
    this.name = "DatabaseError";
  }
}

export interface CreateReviewDeps {
  isSignedIn(): Promise<boolean>;
  getSession(): Promise<ExplorerSession | null>;
  store: ReviewStore;
  /** Server-side log of failures; receives only an event name and code. */
  logError?(event: string, code: string | undefined): void;
}

export type CreateReviewResult =
  | { status: 302; location: string }
  | { status: 400; fieldErrors: ReviewFieldErrors; formError?: string }
  | {
      status: 201;
      review: Review;
      firstStamp: boolean;
      uniqueCafes: number;
    }
  | { status: 403 | 500; formError: string };

export async function createReview(
  _input: unknown,
  _deps: CreateReviewDeps
): Promise<CreateReviewResult> {
  throw new Error("not implemented");
}
