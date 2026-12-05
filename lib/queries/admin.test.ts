// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  ACTIVE_SEASON,
  ADMIN_SEASONS,
  ARCHIVED_SEASON,
  DRAFT_SEASON,
} from "@/components/admin/fixtures";
import { DatabaseError } from "@/lib/reviews/createReview";
import { getAdminSeasons, getSeasonCafes, managedSeasonId } from "./admin";

type Result = { data: unknown; error: unknown };

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const CAFE_A = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";
const RETIRED = "0d9c8b7a-6f5e-4d3c-9b2a-1f0e9d8c7b6a";

const SEASON_ROWS = [
  {
    id: SEASON_ID,
    name: "Winter Cocoa Walk",
    theme: "",
    status: "DRAFT",
    min_checkins: 4,
    winner_count: 3,
    public_seed: "WINTER-COCOA-WAL-2026",
    raffle_drawn_at: null,
    winners: null,
  },
  {
    id: "22222222-2222-4333-8444-555555555555",
    name: "Summer Cold Brew Run",
    theme: "Iced",
    status: "ARCHIVED",
    min_checkins: 2,
    winner_count: 1,
    public_seed: "SUMMER-COLD-BREW-2026",
    raffle_drawn_at: "2026-09-01T03:00:00+00:00",
    winners: ["aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", 7],
  },
];

const CAFE_ROWS = [
  {
    id: CAFE_A,
    season_id: SEASON_ID,
    name: "Rosehip",
    address: "12 Water St",
    latitude: "49.2846",
    longitude: "-123.1088",
    tags: ["quiet"],
    sort_order: 0,
    deleted_at: null,
  },
  {
    id: RETIRED,
    season_id: SEASON_ID,
    name: "Marigold",
    address: "3 Main St",
    latitude: 49.27,
    longitude: -123.1,
    tags: ["jazz"],
    sort_order: 1,
    deleted_at: "2026-10-30T18:00:00+00:00",
  },
];

/** PostgREST builder fake, as in lib/queries/explore.test.ts. */
function fakeClient(results: Record<string, Result>) {
  const calls: Record<string, unknown[][]> = {};
  const from = (table: string) => {
    const log: unknown[][] = (calls[table] = []);
    const result = results[table] ?? { data: null, error: null };
    const builder = {
      select: (...a: unknown[]) => (log.push(["select", ...a]), builder),
      eq: (...a: unknown[]) => (log.push(["eq", ...a]), builder),
      order: (...a: unknown[]) => (log.push(["order", ...a]), builder),
      delete: (...a: unknown[]) => (log.push(["delete", ...a]), builder),
      then: (resolve: (r: Result) => unknown) => resolve(result),
    };
    return builder;
  };
  const client = { from } as unknown as Parameters<typeof getAdminSeasons>[0];
  return { client, calls };
}

describe("getAdminSeasons", () => {
  it("reads every season (no status filter, so DRAFT is included) newest first", async () => {
    const { client, calls } = fakeClient({
      seasons: { data: SEASON_ROWS, error: null },
    });
    await getAdminSeasons(client);

    expect(calls.seasons).toEqual([
      [
        "select",
        "id, name, theme, status, min_checkins, winner_count, public_seed, raffle_drawn_at, winners",
      ],
      ["order", "created_at", { ascending: false }],
    ]);
  });

  it("maps rows to AdminSeason and ignores a malformed winners value", async () => {
    const { client } = fakeClient({
      seasons: { data: SEASON_ROWS, error: null },
    });
    expect(await getAdminSeasons(client)).toEqual([
      {
        id: SEASON_ID,
        name: "Winter Cocoa Walk",
        theme: "",
        status: "DRAFT",
        minCheckins: 4,
        winnerCount: 3,
        publicSeed: "WINTER-COCOA-WAL-2026",
        raffleDrawnAt: null,
        winners: [],
      },
      {
        id: "22222222-2222-4333-8444-555555555555",
        name: "Summer Cold Brew Run",
        theme: "Iced",
        status: "ARCHIVED",
        minCheckins: 2,
        winnerCount: 1,
        publicSeed: "SUMMER-COLD-BREW-2026",
        raffleDrawnAt: "2026-09-01T03:00:00+00:00",
        winners: [],
      },
    ]);
  });

  it("returns the drawn winners in draw order", async () => {
    const winners = [
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    ];
    const { client } = fakeClient({
      seasons: { data: [{ ...SEASON_ROWS[1], winners }], error: null },
    });
    expect((await getAdminSeasons(client))[0]?.winners).toEqual(winners);
  });

  it("returns [] when there are no seasons", async () => {
    const { client } = fakeClient({ seasons: { data: [], error: null } });
    expect(await getAdminSeasons(client)).toEqual([]);
  });

  it("treats a null result as no seasons", async () => {
    const { client } = fakeClient({ seasons: { data: null, error: null } });
    expect(await getAdminSeasons(client)).toEqual([]);
  });

  it("throws a DatabaseError carrying the code", async () => {
    const { client } = fakeClient({
      seasons: { data: null, error: { code: "42501", message: "denied" } },
    });
    await expect(getAdminSeasons(client)).rejects.toEqual(
      new DatabaseError("42501", "denied")
    );
  });
});

describe("getSeasonCafes", () => {
  it("reads the cafes table (not active_cafes) for one season, in stop order", async () => {
    const { client, calls } = fakeClient({
      cafes: { data: CAFE_ROWS, error: null },
    });
    await getSeasonCafes(client, SEASON_ID);

    expect(calls.active_cafes).toBeUndefined();
    expect(calls.cafes).toEqual([
      [
        "select",
        "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at",
      ],
      ["eq", "season_id", SEASON_ID],
      ["order", "sort_order", { ascending: true }],
    ]);
  });

  it("keeps retired cafés and turns numeric strings into numbers", async () => {
    const { client } = fakeClient({ cafes: { data: CAFE_ROWS, error: null } });
    expect(await getSeasonCafes(client, SEASON_ID)).toEqual([
      {
        id: CAFE_A,
        seasonId: SEASON_ID,
        name: "Rosehip",
        address: "12 Water St",
        latitude: 49.2846,
        longitude: -123.1088,
        tags: ["quiet"],
        sortOrder: 0,
        deletedAt: null,
      },
      {
        id: RETIRED,
        seasonId: SEASON_ID,
        name: "Marigold",
        address: "3 Main St",
        latitude: 49.27,
        longitude: -123.1,
        tags: ["jazz"],
        sortOrder: 1,
        deletedAt: "2026-10-30T18:00:00+00:00",
      },
    ]);
  });

  it("treats a null result as no cafés", async () => {
    const { client } = fakeClient({ cafes: { data: null, error: null } });
    expect(await getSeasonCafes(client, SEASON_ID)).toEqual([]);
  });

  it("throws a DatabaseError carrying the code", async () => {
    const { client } = fakeClient({
      cafes: { data: null, error: { code: "PGRST301", message: "jwt" } },
    });
    await expect(getSeasonCafes(client, SEASON_ID)).rejects.toEqual(
      new DatabaseError("PGRST301", "jwt")
    );
  });
});

describe("managedSeasonId (?season=<id>)", () => {
  it("uses the query param when it names a known season", () => {
    expect(managedSeasonId(ADMIN_SEASONS, ARCHIVED_SEASON.id)).toBe(
      ARCHIVED_SEASON.id
    );
  });

  it("falls back to the ACTIVE season for a missing or unknown id", () => {
    expect(managedSeasonId(ADMIN_SEASONS, undefined)).toBe(ACTIVE_SEASON.id);
    expect(managedSeasonId(ADMIN_SEASONS, "not-a-season")).toBe(
      ACTIVE_SEASON.id
    );
  });

  it("ignores a repeated param instead of guessing", () => {
    expect(
      managedSeasonId(ADMIN_SEASONS, [DRAFT_SEASON.id, ARCHIVED_SEASON.id])
    ).toBe(ACTIVE_SEASON.id);
  });

  it("falls back to the newest season when none is ACTIVE", () => {
    expect(managedSeasonId([DRAFT_SEASON, ARCHIVED_SEASON], undefined)).toBe(
      DRAFT_SEASON.id
    );
  });

  it("is null when there are no seasons", () => {
    expect(managedSeasonId([], "anything")).toBeNull();
  });
});
