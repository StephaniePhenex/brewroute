// Concierge scoring and pruning (Issue #11, AC 7.3 / AC 7.4). Pure: the model
// never scores, prunes or orders stops; this code does.
import {
  byScoreThenId,
  orderStops,
  routeMinutes,
  type RoutePoint,
  type TravelMode,
} from "./geo";

export const MAX_CANDIDATES = 4;
/** Score of a café with no reviews yet. */
export const DEFAULT_RATING = 3;
export const NOTE_WEIGHT = 1.2;
export const TAG_WEIGHT = 0.6;

export interface ScoreInput {
  avgRating: number | null;
  matchingNotes: number;
  tagOverlap: number;
}

export function scoreCafe({
  avgRating,
  matchingNotes,
  tagOverlap,
}: ScoreInput): number {
  return (
    (avgRating ?? DEFAULT_RATING) +
    NOTE_WEIGHT * matchingNotes +
    TAG_WEIGHT * tagOverlap
  );
}

/** Lowercased words, split on anything that isn't a letter or digit. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * A term matches a tag when it equals the whole tag or one whole word of it,
 * ignoring case: `quiet` matches `Quiet / Reading`, `read` does not.
 */
export function tagMatches(tag: string, term: string): boolean {
  const needle = term.trim().toLowerCase();
  if (!needle) return false;
  return tag.trim().toLowerCase() === needle || words(tag).includes(needle);
}

/** Café tags matched by at least one term, each counted once. */
export function tagOverlap(
  tags: readonly string[],
  terms: readonly string[]
): number {
  return tags.filter((tag) => terms.some((term) => tagMatches(tag, term)))
    .length;
}

/** The 4 highest scores, highest first (ties by id). */
export function topCandidates<T extends RoutePoint>(
  candidates: readonly T[]
): T[] {
  return [...candidates].sort(byScoreThenId).slice(0, MAX_CANDIDATES);
}

/**
 * Drops the lowest score until the nearest-neighbour route fits the budget,
 * never going below one stop. Returns the survivors highest score first.
 */
export function pruneToBudget<T extends RoutePoint>(
  candidates: readonly T[],
  timeBudget: number,
  mode: TravelMode
): T[] {
  const kept = [...candidates].sort(byScoreThenId);
  while (kept.length > 1 && routeMinutes(orderStops(kept), mode) > timeBudget) {
    kept.pop();
  }
  return kept;
}

export interface NoteHit {
  cafeId: string;
  note: string;
  matched: boolean;
}

/** The first matching note for the café, else its rating (AC 7.4). */
export function citationFor(
  cafeId: string,
  hits: readonly NoteHit[],
  avgRating: number | null
): string {
  const hit = hits.find((h) => h.cafeId === cafeId && h.matched);
  if (hit) return hit.note;
  return avgRating === null
    ? "No ratings yet"
    : `Rated ${avgRating.toFixed(1)} / 5`;
}
