// The three concierge tools (Issue #11, AC 7.2), run in this order by
// planRoute. Each one is a read-only query through a ConciergeDataSource
// built on the caller's Clerk token, so RLS decides what they can see; none
// of them fetches a URL or writes (A10).
import type { Cafe, Review } from "@/lib/types/explore";
import { legKms, orderStops, routeMinutes, type TravelMode } from "./geo";
import { tagOverlap, words, type NoteHit } from "./scoring";

/** Only the review fields the tools use: no user ids or names. */
export type ConciergeReview = Pick<
  Review,
  | "cafeId"
  | "note"
  | "createdAt"
  | "coffeeQuality"
  | "ambiance"
  | "workspaceFriendliness"
>;

/** Read-only data access for the tools. */
export interface ConciergeDataSource {
  /** Live cafés (`active_cafes`) in the season, in stop order. */
  listLiveCafes(seasonId: string): Promise<Cafe[]>;
  /** Every review of those cafés. */
  listReviews(cafeIds: readonly string[]): Promise<ConciergeReview[]>;
}

/**
 * Wraps a source so one route-planning run reads reviews once: steps 1 and 2
 * ask for the same cafés, and the second call reuses the first result.
 */
export function withReviewCache(
  source: ConciergeDataSource
): ConciergeDataSource {
  let cached: { key: string; reviews: Promise<ConciergeReview[]> } | undefined;
  return {
    listLiveCafes: (seasonId) => source.listLiveCafes(seasonId),
    listReviews(cafeIds) {
      const key = [...cafeIds].sort().join("\n");
      if (cached?.key !== key) {
        cached = { key, reviews: source.listReviews(cafeIds) };
      }
      return cached.reviews;
    },
  };
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length;

/** Same rule as EXPLORE's averageRating: mean of per-review means, 1 dp. */
function averageRating(reviews: readonly ConciergeReview[]): number | null {
  if (reviews.length === 0) return null;
  const avg = mean(
    reviews.map((r) =>
      mean([r.coffeeQuality, r.ambiance, r.workspaceFriendliness])
    )
  );
  return Math.round(avg * 10) / 10;
}

// ── Step 1 ──────────────────────────────────────────────────────────────────

export interface GetSeasonalCafesInput {
  seasonId: string;
  /** Mood and flavor chips plus free-text keywords. */
  tags: string[];
}

export interface SeasonalCafe {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  tags: string[];
  /** Average of all three criteria, one decimal; `null` scores as 3. */
  avgRating: number | null;
}

export interface GetSeasonalCafesOutput {
  cafes: SeasonalCafe[];
  /** True when no tag matched and every live café was returned instead. */
  fallback: boolean;
}

export async function getSeasonalCafes(
  source: ConciergeDataSource,
  { seasonId, tags }: GetSeasonalCafesInput
): Promise<GetSeasonalCafesOutput> {
  const live = (await source.listLiveCafes(seasonId)).filter(
    (cafe) => cafe.deletedAt === null && cafe.seasonId === seasonId
  );
  const matched = live.filter((cafe) => tagOverlap(cafe.tags, tags) > 0);
  const fallback = matched.length === 0;
  const picked = fallback ? live : matched;
  if (picked.length === 0) return { cafes: [], fallback };

  const reviews = await source.listReviews(picked.map((c) => c.id));
  return {
    fallback,
    cafes: picked.map((cafe) => ({
      id: cafe.id,
      name: cafe.name,
      latitude: cafe.latitude,
      longitude: cafe.longitude,
      tags: cafe.tags,
      avgRating: averageRating(reviews.filter((r) => r.cafeId === cafe.id)),
    })),
  };
}

// ── Step 2 ──────────────────────────────────────────────────────────────────

export interface SearchCafeReviewsInput {
  cafeIds: string[];
  keywords: string[];
}

export type ReviewHit = NoteHit;

export interface SearchCafeReviewsOutput {
  /** Newest first; `matched` when the note contains a keyword as a word. */
  reviews: ReviewHit[];
}

export async function searchCafeReviews(
  source: ConciergeDataSource,
  { cafeIds, keywords }: SearchCafeReviewsInput
): Promise<SearchCafeReviewsOutput> {
  if (cafeIds.length === 0) return { reviews: [] };
  const wanted = new Set(keywords.map((k) => k.toLowerCase()));
  const reviews = (await source.listReviews(cafeIds))
    .filter((r) => cafeIds.includes(r.cafeId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    reviews: reviews.map((r) => ({
      cafeId: r.cafeId,
      note: r.note,
      matched: words(r.note).some((word) => wanted.has(word)),
    })),
  };
}

// ── Free-text keywords (AC 7.1) ─────────────────────────────────────────────

export const MAX_KEYWORDS = 12;
const MIN_KEYWORD_LENGTH = 3;

// Filler that would match almost any note. Coffee words are never listed.
const STOPWORDS = new Set([
  "about",
  "and",
  "any",
  "are",
  "but",
  "can",
  "could",
  "find",
  "for",
  "from",
  "get",
  "has",
  "have",
  "into",
  "just",
  "like",
  "need",
  "not",
  "please",
  "some",
  "that",
  "the",
  "then",
  "there",
  "this",
  "want",
  "was",
  "what",
  "where",
  "which",
  "with",
  "would",
  "you",
  "your",
]);

/**
 * Lowercase words of 3+ letters, stopwords removed, deduped in first-seen
 * order, at most 12. Splitting on non-letters also drops `<` and `>`.
 */
export function extractKeywords(text: string): string[] {
  const keywords = new Set<string>();
  for (const word of words(text)) {
    if ([...word].length < MIN_KEYWORD_LENGTH || STOPWORDS.has(word)) continue;
    keywords.add(word);
    if (keywords.size === MAX_KEYWORDS) break;
  }
  return [...keywords];
}

// ── Step 3 ──────────────────────────────────────────────────────────────────

export interface RouteCafe {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  score: number;
  /** A matching community note, else the café rating (AC 7.4). */
  citation: string;
}

export interface CalculateRouteOrderInput {
  cafes: RouteCafe[];
  mode: TravelMode;
}

export interface RouteStop {
  cafeId: string;
  name: string;
  /** Street km from the previous stop; 0 for the first. */
  legKm: number;
  citation: string;
}

export interface CalculateRouteOrderOutput {
  stops: RouteStop[];
  totalKm: number;
  /** Travel time plus 20 minutes per stop. */
  totalMinutes: number;
}

export function calculateRouteOrder({
  cafes,
  mode,
}: CalculateRouteOrderInput): CalculateRouteOrderOutput {
  const ordered = orderStops(cafes);
  const legs = legKms(ordered);
  return {
    stops: ordered.map((cafe, index) => ({
      cafeId: cafe.id,
      name: cafe.name,
      // legKms returns one leg per stop.
      legKm: legs[index] as number,
      citation: cafe.citation,
    })),
    totalKm: legs.reduce((sum, leg) => sum + leg, 0),
    totalMinutes: routeMinutes(ordered, mode),
  };
}
