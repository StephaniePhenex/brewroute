// Raffle audit rules (Issue #12, AC 3.1 / 3.5 / 3.7). Pure functions; the
// draw itself is lib/raffleEngine.ts, imported unchanged.
import { normalizePool } from "@/lib/raffleEngine";
import type { SeasonStatus } from "@/lib/types/explore";
import { defaultPublicSeed } from "@/lib/validations/season";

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

const UNNAMED = "Unnamed explorer";

interface Tally {
  total: number;
  cafes: Set<string>;
}

function tally(reviews: readonly ReviewRow[]): Map<string, Tally> {
  const byUser = new Map<string, Tally>();
  for (const { userId, cafeId } of reviews) {
    const entry = byUser.get(userId) ?? { total: 0, cafes: new Set() };
    entry.total += 1;
    entry.cafes.add(cafeId);
    byUser.set(userId, entry);
  }
  return byUser;
}

/** Eligible users.id (unique cafés ≥ minCheckins), as normalizePool orders. */
export function eligiblePool(
  reviews: readonly ReviewRow[],
  minCheckins: number
): string[] {
  const eligible = [...tally(reviews)]
    .filter(([, t]) => t.cafes.size >= minCheckins)
    .map(([userId]) => userId);
  return normalizePool(eligible);
}

/** Season part of a ticket: the seed's name slug without its year. */
function seasonSlug(seasonName: string): string {
  return defaultPublicSeed(seasonName, 0).replace(/-0$/, "");
}

/** `BR-<SEASON>-00N` (AC 3.5); N is the 1-based ticket number. */
export function ticketCode(seasonName: string, ticketNumber: number): string {
  return `BR-${seasonSlug(seasonName)}-${String(ticketNumber).padStart(3, "0")}`;
}

/** Tickets in draw order, with display names. */
export function ticketsFor(
  seasonName: string,
  winners: readonly string[],
  names: ReadonlyMap<string, string>
): Ticket[] {
  return winners.map((userId, i) => ({
    code: ticketCode(seasonName, i + 1),
    userId,
    name: names.get(userId) ?? UNNAMED,
  }));
}

const RANK = { winner: 0, eligible: 1, short: 2 } as const;

/** Per-user totals and status for the participants table (AC 3.1). */
export function buildParticipants(
  reviews: readonly ReviewRow[],
  names: ReadonlyMap<string, string>,
  season: Pick<RaffleSeason, "name" | "minCheckins">,
  winners: readonly string[]
): Participant[] {
  const ticketIndex = new Map(winners.map((id, i) => [id, i]));
  const rows = [...tally(reviews)].map(([userId, t]): Participant => {
    const uniqueCafes = t.cafes.size;
    const index = ticketIndex.get(userId);
    const status: ParticipantStatus =
      index !== undefined
        ? { kind: "winner", ticket: ticketCode(season.name, index + 1) }
        : uniqueCafes >= season.minCheckins
          ? { kind: "eligible" }
          : { kind: "short", short: season.minCheckins - uniqueCafes };
    return {
      userId,
      name: names.get(userId) ?? UNNAMED,
      totalReviews: t.total,
      uniqueCafes,
      repeatVisits: t.total - uniqueCafes,
      status,
    };
  });

  return rows.sort((a, b) => {
    const rank = RANK[a.status.kind] - RANK[b.status.kind];
    if (rank !== 0) return rank;
    if (a.status.kind === "winner" && b.status.kind === "winner") {
      return ticketIndex.get(a.userId)! - ticketIndex.get(b.userId)!;
    }
    if (a.uniqueCafes !== b.uniqueCafes) return b.uniqueCafes - a.uniqueCafes;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.userId < b.userId ? -1 : 1;
  });
}

/** AC 3.7 copy for an empty or short pool; null when the pool covers it. */
export function drawNotice(
  poolSize: number,
  winnerCount: number
): string | null {
  if (poolSize === 0) {
    return "No eligible participants yet, so no tickets are issued.";
  }
  if (poolSize < winnerCount) {
    return poolSize === 1
      ? `Only 1 eligible participant for ${winnerCount} prizes: the only eligible participant wins.`
      : `Only ${poolSize} eligible participants for ${winnerCount} prizes: all ${poolSize} eligible participants win.`;
  }
  return null;
}

/** "Winner", "Eligible" or "N short". */
export function statusLabel(status: ParticipantStatus): string {
  switch (status.kind) {
    case "winner":
      return "Winner";
    case "eligible":
      return "Eligible";
    case "short":
      return `${status.short} short`;
  }
}
