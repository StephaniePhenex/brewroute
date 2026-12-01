// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import { getExploreData } from "./explore";

type Result = { data: unknown; error: unknown };

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const CAFE_A = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";
const CAFE_B = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const RETIRED = "0d9c8b7a-6f5e-4d3c-9b2a-1f0e9d8c7b6a";
const WREN = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const SEASON_ROW = {
  id: SEASON_ID,
  name: "Autumn Crawl",
  theme: "Quiet corners",
  status: "ACTIVE",
  min_checkins: 3,
  winner_count: 2,
  raffle_drawn_at: null,
  winners: null,
};

const CAFE_ROWS = [
  {
    id: CAFE_A,
    season_id: SEASON_ID,
    name: "Rosehip",
    address: "12 Water St",
    latitude: 49.2846,
    longitude: -123.1088,
    tags: ["quiet", "fruity"],
    sort_order: 0,
    deleted_at: null,
  },
  {
    id: CAFE_B,
    season_id: SEASON_ID,
    name: "Fern Filter",
    address: "3 Main St",
    latitude: "49.2700",
    longitude: "-123.1000",
    tags: ["jazz"],
    sort_order: 1,
    deleted_at: null,
  },
];

const REVIEW_ROWS = [
  {
    id: "r-2",
    user_id: WREN,
    cafe_id: RETIRED,
    season_id: SEASON_ID,
    coffee_quality: 3,
    ambiance: 4,
    workspace_friendliness: 5,
    note: "Visited before it closed.",
    created_at: "2026-11-20T18:00:00+00:00",
    users: { display_name: "Wren" },
  },
  {
    id: "r-1",
    user_id: WREN,
    cafe_id: CAFE_A,
    season_id: SEASON_ID,
    coffee_quality: 4,
    ambiance: 5,
    workspace_friendliness: 3,
    note: "Bright pour-over, quiet back room.",
    created_at: "2026-11-10T18:00:00+00:00",
    users: null,
  },
];

/**
 * PostgREST builder fake: records every call per table; awaiting the chain
 * (or maybeSingle) resolves to that table's queued result.
 */
function fakeClient(results: Record<string, Result>) {
  const calls: Record<string, unknown[][]> = {};
  const from = (table: string) => {
    const log: unknown[][] = (calls[table] = []);
    const result = results[table] ?? { data: null, error: null };
    const builder = {
      select: (...a: unknown[]) => (log.push(["select", ...a]), builder),
      eq: (...a: unknown[]) => (log.push(["eq", ...a]), builder),
      order: (...a: unknown[]) => (log.push(["order", ...a]), builder),
      maybeSingle: async () => (log.push(["maybeSingle"]), result),
      then: (resolve: (r: Result) => unknown) => resolve(result),
    };
    return builder;
  };
  const client = { from } as unknown as Parameters<typeof getExploreData>[0];
  return { client, calls };
}

function liveClient(overrides: Record<string, Result> = {}) {
  return fakeClient({
    seasons: { data: SEASON_ROW, error: null },
    active_cafes: { data: CAFE_ROWS, error: null },
    reviews: { data: REVIEW_ROWS, error: null },
    ...overrides,
  });
}

describe("getExploreData", () => {
  it("returns null when no season is ACTIVE, without loading cafés or reviews", async () => {
    const { client, calls } = fakeClient({
      seasons: { data: null, error: null },
    });

    expect(await getExploreData(client)).toBeNull();
    expect(calls.seasons).toEqual([
      [
        "select",
        "id, name, theme, status, min_checkins, winner_count, raffle_drawn_at, winners",
      ],
      ["eq", "status", "ACTIVE"],
      ["maybeSingle"],
    ]);
    expect(calls.active_cafes).toBeUndefined();
    expect(calls.reviews).toBeUndefined();
  });

  it("maps the ACTIVE season, including the AC 5.6 raffle fields", async () => {
    const data = await getExploreData(liveClient().client);

    expect(data?.season).toEqual({
      id: SEASON_ID,
      name: "Autumn Crawl",
      theme: "Quiet corners",
      status: "ACTIVE",
      minCheckins: 3,
      winnerCount: 2,
      raffleDrawnAt: null,
      winners: [],
    });
  });

  it("returns drawn raffle results and ignores a malformed winners value", async () => {
    const drawn = await getExploreData(
      liveClient({
        seasons: {
          data: {
            ...SEASON_ROW,
            raffle_drawn_at: "2026-12-20T03:00:00+00:00",
            winners: [WREN, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
          },
          error: null,
        },
      }).client
    );
    expect(drawn?.season.raffleDrawnAt).toBe("2026-12-20T03:00:00+00:00");
    expect(drawn?.season.winners).toEqual([
      WREN,
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    ]);

    const malformed = await getExploreData(
      liveClient({
        seasons: { data: { ...SEASON_ROW, winners: { a: 1 } }, error: null },
      }).client
    );
    expect(malformed?.season.winners).toEqual([]);
  });

  it("loads live cafés from active_cafes in stop order, keeping uuid ids", async () => {
    const { client, calls } = liveClient();

    const data = await getExploreData(client);

    expect(calls.active_cafes).toEqual([
      [
        "select",
        "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at",
      ],
      ["eq", "season_id", SEASON_ID],
      ["order", "sort_order", { ascending: true }],
    ]);
    expect(data?.cafes).toEqual([
      {
        id: CAFE_A,
        seasonId: SEASON_ID,
        name: "Rosehip",
        address: "12 Water St",
        latitude: 49.2846,
        longitude: -123.1088,
        tags: ["quiet", "fruity"],
        sortOrder: 0,
        deletedAt: null,
      },
      {
        id: CAFE_B,
        seasonId: SEASON_ID,
        name: "Fern Filter",
        address: "3 Main St",
        // PostgREST may send numeric as a string; the map needs numbers.
        latitude: 49.27,
        longitude: -123.1,
        tags: ["jazz"],
        sortOrder: 1,
        deletedAt: null,
      },
    ]);
  });

  it("loads the season's reviews newest first with author names, retired cafés included", async () => {
    const { client, calls } = liveClient();

    const data = await getExploreData(client);

    expect(calls.reviews).toEqual([
      [
        "select",
        "id, user_id, cafe_id, season_id, coffee_quality, ambiance, workspace_friendliness, note, created_at, users(display_name)",
      ],
      ["eq", "season_id", SEASON_ID],
      ["order", "created_at", { ascending: false }],
    ]);
    expect(data?.reviews).toEqual([
      {
        id: "r-2",
        userId: WREN,
        cafeId: RETIRED,
        seasonId: SEASON_ID,
        coffeeQuality: 3,
        ambiance: 4,
        workspaceFriendliness: 5,
        note: "Visited before it closed.",
        createdAt: "2026-11-20T18:00:00+00:00",
        authorName: "Wren",
      },
      {
        id: "r-1",
        userId: WREN,
        cafeId: CAFE_A,
        seasonId: SEASON_ID,
        coffeeQuality: 4,
        ambiance: 5,
        workspaceFriendliness: 3,
        note: "Bright pour-over, quiet back room.",
        createdAt: "2026-11-10T18:00:00+00:00",
        // users row not visible (or missing): a neutral label, never blank.
        authorName: "Explorer",
      },
    ]);
  });

  it("treats null café and review payloads as empty lists", async () => {
    const data = await getExploreData(
      liveClient({
        active_cafes: { data: null, error: null },
        reviews: { data: null, error: null },
      }).client
    );
    expect(data?.cafes).toEqual([]);
    expect(data?.reviews).toEqual([]);
  });

  it.each(["seasons", "active_cafes", "reviews"])(
    "throws a DatabaseError with the code when %s fails",
    async (table) => {
      const { client } = liveClient({
        [table]: { data: null, error: { code: "42501", message: "denied" } },
      });

      const error = await getExploreData(client).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(DatabaseError);
      expect(error).toMatchObject({ code: "42501" });
    }
  );
});
