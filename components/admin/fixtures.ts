// Organizer test fixtures (Issue #9): one season per status, and a managed
// season whose cafés include a retired one, so tables, badges and the
// Remove / Restore split all have something to show.
import type { AdminSeason } from "@/components/admin/contracts";
import type { Cafe } from "@/lib/types/explore";

export const ACTIVE_SEASON: AdminSeason = {
  id: "season-autumn",
  name: "Autumn Pour-Over Crawl",
  theme: "Quiet corners and fruity pour-overs",
  status: "ACTIVE",
  minCheckins: 3,
  winnerCount: 2,
  raffleDrawnAt: null,
  winners: [],
  publicSeed: "AUTUMN-POUR-OVER-2026",
};

export const ARCHIVED_SEASON: AdminSeason = {
  id: "season-summer",
  name: "Summer Cold Brew Run",
  theme: "Iced and outdoors",
  status: "ARCHIVED",
  minCheckins: 2,
  winnerCount: 1,
  raffleDrawnAt: "2026-09-01T03:00:00Z",
  winners: ["user-wren"],
  publicSeed: "SUMMER-COLD-BREW-2026",
};

export const DRAFT_SEASON: AdminSeason = {
  id: "season-winter",
  name: "Winter Cocoa Walk",
  theme: "",
  status: "DRAFT",
  minCheckins: 4,
  winnerCount: 3,
  raffleDrawnAt: null,
  winners: [],
  publicSeed: "WINTER-COCOA-WAL-2026",
};

export const ADMIN_SEASONS: AdminSeason[] = [
  DRAFT_SEASON,
  ACTIVE_SEASON,
  ARCHIVED_SEASON,
];

function cafe(
  id: string,
  name: string,
  sortOrder: number,
  deletedAt: string | null = null
): Cafe {
  return {
    id,
    seasonId: ACTIVE_SEASON.id,
    name,
    address: `${sortOrder + 10} Water St, Vancouver`,
    latitude: 49.28 + sortOrder / 1000,
    longitude: -123.11 - sortOrder / 1000,
    tags: ["Quiet / Reading", "Pour-over"],
    sortOrder,
    deletedAt,
  };
}

/** Deliberately out of stop order; Marigold is retired. */
export const MANAGED_CAFES: Cafe[] = [
  cafe("cafe-fern", "Fern & Filter", 3),
  cafe("cafe-marigold", "Marigold Social", 2, "2026-10-30T18:00:00Z"),
  cafe("cafe-lantern", "Paper Lantern Coffee", 1),
  cafe("cafe-rosehip", "Rosehip Espresso Bar", 4),
];
