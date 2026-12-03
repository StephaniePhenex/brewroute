// Pure model for the Coffee Passport stamp book (Issue #8, AC 6.1 / 6.3).
// Rebuilt from the current review list, so a delete recomputes stamps and
// raffle eligibility without another query.
import {
  averageRating,
  liveCafes,
  raffleCafeIds,
  raffleProgress,
  raffleStatus,
  stampCounter,
  stampedCafeIds,
  stopLabel,
} from "@/lib/exploreUtils";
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

const byNewest = (a: Review, b: Review): number =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt);

export function buildPassport(
  season: Season,
  cafes: readonly Cafe[],
  reviews: readonly Review[],
  session: ExplorerSession | null
): Passport {
  const live = liveCafes(cafes.filter((c) => c.seasonId === season.id));
  const seasonReviews = reviews.filter((r) => r.seasonId === season.id);
  const stampedIds = stampedCafeIds(
    seasonReviews,
    session,
    season.id,
    new Set(live.map((c) => c.id))
  );

  const stamps = live.map((cafe, index): PassportStamp => {
    const cafeReviews = seasonReviews.filter((r) => r.cafeId === cafe.id);
    const own = session
      ? cafeReviews.filter((r) => r.userId === session.userId).sort(byNewest)
      : [];
    return {
      cafe,
      index,
      stop: stopLabel(index),
      stamped: stampedIds.has(cafe.id),
      rating: averageRating(cafeReviews),
      latestNote: own[0]?.note ?? null,
      ownRating: averageRating(own),
      stampedAt: own.at(-1)?.createdAt ?? null,
    };
  });

  const raffleCount = raffleCafeIds(seasonReviews, session, season.id).size;
  return {
    stamps,
    stampedCount: stampedIds.size,
    counter: stampCounter(session, stampedIds.size, live.length),
    progress: raffleProgress(raffleCount, season.minCheckins),
    status: raffleStatus(season, raffleCount, session),
  };
}
