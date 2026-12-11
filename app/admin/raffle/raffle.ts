// Raffle audit rules (Issue #12, AC 3.1 / 3.5 / 3.7). Pure functions; the
// draw itself is lib/raffleEngine.ts, imported unchanged.
import type { SeasonStatus } from "@/lib/types/explore";

/** One stored review, reduced to what eligibility needs. */
export interface ReviewRow {
  userId: string;
  cafeId: string;
}

/** The season as the raffle desk sees it. */
export interface RaffleSeason {
  id: string;
  name: string;
  status: SeasonStatus;
  minCheckins: number;
  winnerCount: number;
  publicSeed: string;
  raffleDrawnAt: string | null;
  /** Frozen eligible pool once drawn, else empty. */
  poolSnapshot: string[];
  /** Winning users.id in ticket order once drawn, else empty. */
  winners: string[];
}

export type ParticipantStatus =
  | { kind: "winner"; ticket: string }
  | { kind: "eligible" }
  | { kind: "short"; short: number };

export interface Participant {
  userId: string;
  name: string;
  totalReviews: number;
  uniqueCafes: number;
  /** totalReviews − uniqueCafes: second and later notes at a stamped café. */
  repeatVisits: number;
  status: ParticipantStatus;
}

export interface Ticket {
  code: string;
  userId: string;
  name: string;
}

/** Per-user totals and status for the participants table (AC 3.1). */
export function buildParticipants(
  _reviews: readonly ReviewRow[],
  _names: ReadonlyMap<string, string>,
  _season: Pick<RaffleSeason, "name" | "minCheckins">,
  _winners: readonly string[]
): Participant[] {
  throw new Error("not implemented");
}

/** Eligible users.id (unique cafés ≥ minCheckins), as normalizePool orders. */
export function eligiblePool(
  _reviews: readonly ReviewRow[],
  _minCheckins: number
): string[] {
  throw new Error("not implemented");
}

/** `BR-<SEASON>-00N` (AC 3.5); N is the 1-based ticket number. */
export function ticketCode(_seasonName: string, _ticketNumber: number): string {
  throw new Error("not implemented");
}

/** Tickets in draw order, with display names. */
export function ticketsFor(
  _seasonName: string,
  _winners: readonly string[],
  _names: ReadonlyMap<string, string>
): Ticket[] {
  throw new Error("not implemented");
}

/** AC 3.7 copy for an empty or short pool; null when the pool covers it. */
export function drawNotice(
  _poolSize: number,
  _winnerCount: number
): string | null {
  throw new Error("not implemented");
}

/** "Winner", "Eligible" or "N short". */
export function statusLabel(_status: ParticipantStatus): string {
  throw new Error("not implemented");
}
