// Pure model for the Coffee Passport stamp book (Issue #8, AC 6.1 / 6.3).
import type {
  Cafe,
  ExplorerSession,
  RaffleProgress,
  Review,
  Season,
} from "@/lib/types/explore";

/** One live café of the ACTIVE season as a passport stamp. */
export interface PassportStamp {
  cafe: Cafe;
  /** Position in the live stop order (drives colour, shape and tilt). */
  index: number;
  /** Two-digit stop label, e.g. `"01"`. */
  stop: string;
  stamped: boolean;
  /** Community average across every review of this café; null when none. */
  rating: number | null;
  /** The explorer's own latest tasting note here, or null. */
  latestNote: string | null;
  /** The explorer's own average score here (1 decimal), or null. */
  ownRating: number | null;
  /** ISO time of the explorer's first check-in here (the stamp date). */
  stampedAt: string | null;
}

export interface Passport {
  stamps: PassportStamp[];
  stampedCount: number;
  /** `"X/Y STAMPS"` or `"SIGNED OUT"`. */
  counter: string;
  /** Raffle eligibility progress (retired cafés count, AC 3.1). */
  progress: RaffleProgress;
  /** AC 5.6 sentence from `raffleStatus`. */
  status: string;
}

export function buildPassport(
  season: Season,
  cafes: readonly Cafe[],
  reviews: readonly Review[],
  session: ExplorerSession | null
): Passport {
  void [season, cafes, reviews, session];
  throw new Error("buildPassport: not implemented");
}
