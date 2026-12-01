// Check-in logic for the createReview Server Action (Issue #7, AC 5.1–5.5).
//
// Order: Clerk session (302) → Zod (400) → users row → live café → insert.
// The signed-out check comes first and touches no database, so a signed-out
// visitor is always sent to sign-in. Every query runs through a ReviewStore
// built on the user's own Clerk token, so RLS (reviews_insert_own) is the
// final authority; the result codes here only make its decisions readable.
import { signInRedirect } from "@/lib/auth/rbac";
import type { ExplorerSession, Review } from "@/lib/types/explore";
import {
  parseReviewInput,
  type ReviewFieldErrors,
} from "@/lib/validations/review";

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
  /**
   * Builds the user-scoped store. Called only after the sign-in check and
   * validation, so a signed-out request never needs Supabase configured.
   */
  getStore(): ReviewStore;
  /** Server-side log of failures; receives only an event name and code. */
  logError?(event: string, code: string | undefined): void;
}

export type CreateReviewResult =
  | { status: 302; location: string }
  | { status: 400; fieldErrors: ReviewFieldErrors; formError?: string }
  | {
      status: 201;
      review: Review;
      /** True on the user's first review of this café: run the AC 5.4 unlock. */
      firstStamp: boolean;
      /** Unique cafés reviewed this season, retired ones included (AC 3.1). */
      uniqueCafes: number;
    }
  | { status: 403 | 500; formError: string };

const NOT_OPEN = "This café isn't open for check-ins this season.";
const FORBIDDEN = "You can't check in here right now.";
const FAILED = "Something went wrong. Please try again.";

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `/?cafe=<id>` so the drawer reopens after sign-in (AC 5.1), else `/`. */
function returnPathFor(input: unknown): string {
  const cafeId =
    typeof input === "object" && input !== null
      ? (input as { cafeId?: unknown }).cafeId
      : undefined;
  return typeof cafeId === "string" && GUID.test(cafeId)
    ? `/?cafe=${cafeId}`
    : "/";
}

function defaultLogError(event: string, code: string | undefined): void {
  console.error(`[${event}] failed (code ${code ?? "unknown"})`);
}

export async function createReview(
  input: unknown,
  deps: CreateReviewDeps
): Promise<CreateReviewResult> {
  if (!(await deps.isSignedIn())) return signInRedirect(returnPathFor(input));

  const parsed = parseReviewInput(input);
  if (!parsed.ok) return { status: 400, fieldErrors: parsed.fieldErrors };
  const data = parsed.data;

  // Supabase is only touched from here on, so a signed-out or invalid
  // request never needs it configured, and a construction failure is a 500.
  let step = "createReview.store";
  try {
    const store = deps.getStore();

    step = "createReview.session";
    const session = await deps.getSession();
    if (!session) return signInRedirect(returnPathFor(input));

    step = "createReview.cafe";
    const cafe = await store.findLiveCafe(data.cafeId);
    if (!cafe) return { status: 400, fieldErrors: {}, formError: NOT_OPEN };

    step = "createReview.history";
    const reviewed = new Set(
      await store.listOwnCafeIds(session.userId, cafe.seasonId)
    );
    const firstStamp = !reviewed.has(cafe.id);

    step = "createReview.insert";
    const inserted = await store.insertReview({
      cafeId: cafe.id,
      seasonId: cafe.seasonId,
      coffeeQuality: data.coffeeQuality,
      ambiance: data.ambiance,
      workspaceFriendliness: data.workspaceFriendliness,
      note: data.note,
    });
    reviewed.add(cafe.id);

    return {
      status: 201,
      firstStamp,
      uniqueCafes: reviewed.size,
      review: {
        id: inserted.id,
        userId: inserted.userId,
        cafeId: cafe.id,
        seasonId: cafe.seasonId,
        coffeeQuality: data.coffeeQuality,
        ambiance: data.ambiance,
        workspaceFriendliness: data.workspaceFriendliness,
        note: data.note,
        createdAt: inserted.createdAt,
        authorName: session.displayName,
      },
    };
  } catch (error) {
    const code = error instanceof DatabaseError ? error.code : undefined;
    (deps.logError ?? defaultLogError)(step, code);
    if (code === "42501") return { status: 403, formError: FORBIDDEN };
    // FK (café/season mismatch) or CHECK: the café changed under us.
    if (code === "23503" || code === "23514") {
      return { status: 400, fieldErrors: {}, formError: NOT_OPEN };
    }
    return { status: 500, formError: FAILED };
  }
}
