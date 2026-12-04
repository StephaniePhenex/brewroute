// Mock data for the STAMP view (Issue #8): the EXPLORE fixture plus one
// ARCHIVED season, so the archive's Season filter has something to switch to.
//
// Fixture facts the tests rely on:
// - Seasons newest first: Autumn (ACTIVE), then Summer (ARCHIVED, drawn).
// - 11 reviews in total: 9 in Autumn, 2 in Summer.
// - `s-01` (Wren, Summer) was written at 03:00 UTC on Aug 1, which is still
//   Jul 31 in Vancouver.
// - `cafe-marigold` is retired, so its review `r-04` reads "(retired)".

import { MOCK_CAFES, MOCK_REVIEWS, MOCK_SEASON } from "@/lib/mocks/explore";
import type { StampData } from "@/lib/queries/reviews";
import type { Cafe, Review, Season } from "@/lib/types/explore";

export const MOCK_SUMMER_SEASON: Season = {
  id: "season-summer-2026",
  name: "Summer Cold Brew Walk",
  theme: "Patios, tonic, and long evenings",
  status: "ARCHIVED",
  minCheckins: 2,
  winnerCount: 1,
  raffleDrawnAt: "2026-09-01T19:00:00Z",
  winners: ["u-mika"],
};

const TIDEPOOL: Cafe = {
  id: "cafe-tidepool",
  seasonId: MOCK_SUMMER_SEASON.id,
  name: "Tidepool Cold Bar",
  address: "1 Beach Ave, Vancouver, BC",
  latitude: 49.2866,
  longitude: -123.1423,
  tags: ["patio", "cold brew"],
  sortOrder: 1,
  deletedAt: null,
};

const SUMMER_REVIEWS: Review[] = [
  {
    id: "s-01",
    userId: "u-explorer",
    authorName: "Wren",
    cafeId: TIDEPOOL.id,
    seasonId: MOCK_SUMMER_SEASON.id,
    coffeeQuality: 4,
    ambiance: 5,
    workspaceFriendliness: 2,
    note: "Nitro cold brew with orange peel on the sea wall patio.",
    createdAt: "2026-08-01T03:00:00Z",
  },
  {
    id: "s-02",
    userId: "u-mika",
    authorName: "Mika",
    cafeId: TIDEPOOL.id,
    seasonId: MOCK_SUMMER_SEASON.id,
    coffeeQuality: 3,
    ambiance: 4,
    workspaceFriendliness: 3,
    note: "Espresso tonic was bright but a little thin.",
    createdAt: "2026-07-20T18:00:00Z",
  },
];

export const MOCK_STAMP_DATA: StampData = {
  seasons: [MOCK_SEASON, MOCK_SUMMER_SEASON],
  activeSeason: MOCK_SEASON,
  cafes: [...MOCK_CAFES, TIDEPOOL],
  reviews: [...MOCK_REVIEWS, ...SUMMER_REVIEWS],
};
