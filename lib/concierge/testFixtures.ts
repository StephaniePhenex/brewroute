// Test-only fixtures for lib/concierge (Issue #11): a small Vancouver season
// shaped like supabase/seed.sql, whose tags use the concierge chip labels, and
// an in-memory ConciergeDataSource that records the order of its reads.
import { vi } from "vitest";
import type { Cafe, Review } from "@/lib/types/explore";
import type { ConciergeDataSource } from "./tools";

export const SEASON = "11111111-2222-4333-8444-555555555555";
export const OTHER_SEASON = "99999999-2222-4333-8444-555555555555";

function cafe(
  id: string,
  name: string,
  tags: string[],
  latitude: number,
  longitude: number,
  sortOrder: number,
  overrides: Partial<Cafe> = {}
): Cafe {
  return {
    id,
    seasonId: SEASON,
    name,
    address: `${sortOrder + 1} Granville St`,
    latitude,
    longitude,
    tags,
    sortOrder,
    deletedAt: null,
    ...overrides,
  };
}

export const CAFES: Cafe[] = [
  cafe(
    "cafe-a",
    "Paper Lantern",
    ["Quiet / Reading", "Fruity / floral"],
    49.2827,
    -123.1207,
    0
  ),
  cafe(
    "cafe-b",
    "Blue Note Roasters",
    ["Jazz", "Chocolatey"],
    49.283,
    -123.115,
    1
  ),
  cafe(
    "cafe-c",
    "Quiet Quarter",
    ["Quiet / Reading", "Workspace"],
    49.28,
    -123.11,
    2
  ),
  cafe(
    "cafe-d",
    "Orchard Bar",
    ["Fruity / floral", "Workspace"],
    49.285,
    -123.125,
    3
  ),
  cafe("cafe-e", "Cold Front", ["Cold brew"], 49.27, -123.1, 4),
  // A live source never returns retired cafés; the tools still drop them.
  cafe("cafe-r", "Last Light", ["Quiet / Reading"], 49.281, -123.12, 5, {
    deletedAt: "2026-11-20T18:00:00.000Z",
  }),
  cafe("cafe-x", "Elsewhere", ["Quiet / Reading"], 49.29, -123.13, 0, {
    seasonId: OTHER_SEASON,
  }),
];

function review(
  id: string,
  cafeId: string,
  [coffeeQuality, ambiance, workspaceFriendliness]: [number, number, number],
  note: string,
  createdAt: string
): Review {
  return {
    id,
    userId: "user-1",
    cafeId,
    seasonId: SEASON,
    coffeeQuality,
    ambiance,
    workspaceFriendliness,
    note,
    createdAt,
    authorName: "Wren",
  };
}

/**
 * Newest first. Average ratings: a 4.5, b 3.3, c 4.3, d 4.0, e unrated.
 * With the default chips (quiet, reading, fruity, floral) r1, r2, r4 and r5
 * match; r3 does not.
 */
export const REVIEWS: Review[] = [
  review(
    "r1",
    "cafe-a",
    [5, 5, 4],
    "Fruity Ethiopian pour-over and a quiet corner to read.",
    "2026-11-30T20:00:00.000Z"
  ),
  review(
    "r2",
    "cafe-a",
    [4, 4, 5],
    "Floral notes, soft music, very quiet.",
    "2026-11-29T20:00:00.000Z"
  ),
  review(
    "r3",
    "cafe-b",
    [4, 3, 3],
    "Great jazz trio on Fridays, chocolatey mocha.",
    "2026-11-28T20:00:00.000Z"
  ),
  review(
    "r4",
    "cafe-c",
    [3, 5, 5],
    "Quiet desks and fast wifi all afternoon.",
    "2026-11-27T20:00:00.000Z"
  ),
  review(
    "r5",
    "cafe-d",
    [4, 4, 4],
    "Bright fruity cold brew and big tables.",
    "2026-11-26T20:00:00.000Z"
  ),
  review(
    "r6",
    "cafe-r",
    [5, 5, 5],
    "Quiet and lovely, sad it closed.",
    "2026-11-10T20:00:00.000Z"
  ),
];

export function fakeSource({
  cafes = CAFES,
  reviews = REVIEWS,
  error,
}: { cafes?: Cafe[]; reviews?: Review[]; error?: Error } = {}) {
  const calls: string[] = [];
  const source: ConciergeDataSource = {
    listLiveCafes: vi.fn(async (seasonId: string) => {
      calls.push("listLiveCafes");
      if (error) throw error;
      return cafes.filter((c) => c.seasonId === seasonId);
    }),
    listReviews: vi.fn(async (cafeIds: readonly string[]) => {
      calls.push("listReviews");
      if (error) throw error;
      return reviews.filter((r) => cafeIds.includes(r.cafeId));
    }),
  };
  return { source, calls };
}
