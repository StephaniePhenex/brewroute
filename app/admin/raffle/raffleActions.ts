// Organizer raffle actions (Issue #12, AC 1.1, 3.2–3.8). The "use server"
// wrappers in ./actions.ts inject Clerk, the users row and the stores; this
// module holds the rules so they can be unit-tested. Each action returns its
// HTTP status in the body (docs/ARCHITECTURE.md §3).
//
// Order: Clerk session (no query) → id and Zod checks (no query) → users.role
// must be ADMIN (ensure_current_user, never a token claim) → reads with the
// user-scoped client (RLS) → the one raffle write.
import type { ExplorerSession } from "@/lib/types/explore";
import type {
  RaffleConfigFieldErrors,
  RaffleConfigInput,
} from "@/app/admin/raffle/config";
import type {
  Participant,
  RaffleSeason,
  ReviewRow,
  Ticket,
} from "@/app/admin/raffle/raffle";

/** A computed draw: preview (not stored) or the published result. */
export interface DrawView {
  poolSize: number;
  winnerCount: number;
  tickets: Ticket[];
  notice: string | null;
}

export interface RaffleDashboard {
  season: RaffleSeason;
  participants: Participant[];
  /** The published draw once run, else null. */
  published: DrawView | null;
}

type Denied = { status: 403 | 404 | 500; formError: string };
type Locked = { status: 409; formError: string };

export type DashboardResult =
  { status: 200; dashboard: RaffleDashboard } | Denied;
export type PreviewRaffleResult = { status: 200; draw: DrawView } | Denied;
export type RunRaffleResult =
  { status: 200; dashboard: RaffleDashboard } | Locked | Denied;
export type VerifyRaffleResult =
  | { status: 200; drawn: false }
  | { status: 200; drawn: true; verified: boolean; expected: Ticket[] }
  | Denied;
export type UpdateRaffleConfigResult =
  | { status: 200; season: RaffleSeason }
  | { status: 400; fieldErrors: RaffleConfigFieldErrors }
  | Locked
  | Denied;

export interface RaffleActions {
  getDashboard(seasonId: string): Promise<DashboardResult>;
  previewRaffle(seasonId: string): Promise<PreviewRaffleResult>;
  runRaffle(seasonId: string): Promise<RunRaffleResult>;
  verifyRaffle(seasonId: string): Promise<VerifyRaffleResult>;
  updateRaffleConfig(
    seasonId: string,
    input: RaffleConfigInput
  ): Promise<UpdateRaffleConfigResult>;
}

/** Reads under the caller's RLS (user-scoped client). */
export interface RaffleReader {
  getSeason(seasonId: string): Promise<RaffleSeason | null>;
  /** Every review in the season, all pages. */
  listSeasonReviews(seasonId: string): Promise<ReviewRow[]>;
  /** users.display_name for the given ids. */
  listDisplayNames(userIds: readonly string[]): Promise<Map<string, string>>;
}

export interface RaffleWriter {
  /** User-scoped UPDATE of the three inputs; the PT409 trigger guards it. */
  saveConfig(
    seasonId: string,
    config: RaffleConfigInput
  ): Promise<RaffleSeason | null>;
  /**
   * Writes pool_snapshot, winners and raffle_drawn_at once, only where
   * raffle_drawn_at is still null. Returns false when another run won.
   */
  finalize(
    seasonId: string,
    result: { poolSnapshot: string[]; winners: string[]; drawnAt: string }
  ): Promise<boolean>;
}

export interface RaffleDeps {
  isSignedIn(): Promise<boolean>;
  getSession(): Promise<ExplorerSession | null>;
  getReader(): RaffleReader;
  getWriter(): RaffleWriter;
  now(): Date;
  /** Step name and database error code only (A09). */
  logError?(step: string, code: string | undefined): void;
  /** Raffle runs are logged without ids or names (A09). */
  logRun?(event: string): void;
}

export const RAFFLE_MESSAGES = {
  forbidden: "Only organizers can do that.",
  seasonMissing: "That season doesn't exist.",
  alreadyDrawn:
    "This raffle has already been drawn. Published results can't change.",
  failed: "Something went wrong. Try again.",
} as const;

export function createRaffleActions(_deps: RaffleDeps): RaffleActions {
  throw new Error("not implemented");
}
