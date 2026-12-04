// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import { getStampData } from "./reviews";

type Result = { data: unknown; error: unknown };

const AUTUMN = "11111111-2222-4333-8444-555555555555";
const SUMMER = "22222222-3333-4444-8555-666666666666";
const CAFE_A = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";
const RETIRED = "0d9c8b7a-6f5e-4d3c-9b2a-1f0e9d8c7b6a";
const WREN = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const SEASON_ROWS = [
  {
    id: AUTUMN,
    name: "Autumn Crawl",
    theme: "Quiet corners",
    status: "ACTIVE",
    min_checkins: 3,
    winner_count: 2,
    raffle_drawn_at: null,
    winners: null,
  },
  {
    id: SUMMER,
    name: "Summer Walk",
    theme: "Patios",
    status: "ARCHIVED",
    min_checkins: 2,
    winner_count: 1,
    raffle_drawn_at: "2026-09-01T19:00:00+00:00",
    winners: [WREN],
  },
];

const CAFE_ROWS = [
  {
    id: CAFE_A,
    season_id: AUTUMN,
    name: "Rosehip",
    address: "12 Water St",
    latitude: "49.2846",
    longitude: -123.1088,
    tags: ["quiet"],
    sort_order: 0,
    deleted_at: null,
  },
  {
    id: RETIRED,
    season_id: AUTUMN,
    name: "Marigold",
    address: "9 Hastings St",
    latitude: 49.28,
    longitude: -123.1,
    tags: ["jazz"],
    sort_order: 1,
    deleted_at: "2026-11-01T00:00:00+00:00",
  },
];

const REVIEW_ROWS = [
  {
    id: "r-1",
    user_id: WREN,
    cafe_id: RETIRED,
    season_id: AUTUMN,
    coffee_quality: 3,
    ambiance: 4,
    workspace_friendliness: 5,
    note: "Visited before it closed.",
    created_at: "2026-11-20T18:00:00+00:00",
    users: { display_name: "Wren" },
  },
  {
    id: "r-2",
    user_id: WREN,
    cafe_id: CAFE_A,
    season_id: AUTUMN,
    coffee_quality: 4,
    ambiance: 5,
    workspace_friendliness: 3,
    note: "Bright pour-over, quiet back room.",
    created_at: "2026-11-10T18:00:00+00:00",
    users: null,
  },
];

/** PostgREST builder fake: records calls per table, resolves its result. */
function fakeClient(results: Record<string, Result>) {
  const calls: Record<string, unknown[][]> = {};
  const from = (table: string) => {
    const log: unknown[][] = (calls[table] = []);
    const result = results[table] ?? { data: null, error: null };
    const builder = {
      select: (...a: unknown[]) => (log.push(["select", ...a]), builder),
      eq: (...a: unknown[]) => (log.push(["eq", ...a]), builder),
      neq: (...a: unknown[]) => (log.push(["neq", ...a]), builder),
      order: (...a: unknown[]) => (log.push(["order", ...a]), builder),
      then: (resolve: (r: Result) => unknown) => resolve(result),
    };
    return builder;
  };
  const client = { from } as unknown as Parameters<typeof getStampData>[0];
  return { client, calls };
}

function stampClient(overrides: Record<string, Result> = {}) {
  return fakeClient({
    seasons: { data: SEASON_ROWS, error: null },
    cafes: { data: CAFE_ROWS, error: null },
    reviews: { data: REVIEW_ROWS, error: null },
    ...overrides,
  });
}

describe("getStampData (Issue #8)", () => {
  it("lists published seasons newest first, never DRAFT (AC 6.1)", async () => {
    const { client, calls } = stampClient();
    const data = await getStampData(client);

    expect(calls.seasons).toContainEqual(["neq", "status", "DRAFT"]);
    expect(calls.seasons).toContainEqual([
      "order",
      "created_at",
      { ascending: false },
    ]);
    expect(data.seasons.map((s) => s.id)).toEqual([AUTUMN, SUMMER]);
    expect(data.seasons[1]).toEqual({
      id: SUMMER,
      name: "Summer Walk",
      theme: "Patios",
      status: "ARCHIVED",
      minCheckins: 2,
      winnerCount: 1,
      raffleDrawnAt: "2026-09-01T19:00:00+00:00",
      winners: [WREN],
    });
  });

  it("picks out the ACTIVE season for the passport, null winners read as none", async () => {
    const data = await getStampData(stampClient().client);
    expect(data.activeSeason?.id).toBe(AUTUMN);
    expect(data.activeSeason?.winners).toEqual([]);
  });

  it("returns activeSeason null between seasons", async () => {
    const data = await getStampData(
      stampClient({ seasons: { data: [SEASON_ROWS[1]], error: null } }).client
    );
    expect(data.activeSeason).toBeNull();
    expect(data.seasons).toHaveLength(1);
  });

  it("reads the cafes table (not active_cafes) so retired cafés keep their deleted_at (AC 6.2)", async () => {
    const { client, calls } = stampClient();
    const data = await getStampData(client);

    expect(calls.active_cafes).toBeUndefined();
    expect(data.cafes).toEqual([
      expect.objectContaining({
        id: CAFE_A,
        latitude: 49.2846,
        deletedAt: null,
      }),
      expect.objectContaining({
        id: RETIRED,
        deletedAt: "2026-11-01T00:00:00+00:00",
      }),
    ]);
  });

  it("loads every review newest first with its author name (AC 6.2)", async () => {
    const { client, calls } = stampClient();
    const data = await getStampData(client);

    expect(calls.reviews).toContainEqual([
      "order",
      "created_at",
      { ascending: false },
    ]);
    expect(data.reviews).toEqual([
      {
        id: "r-1",
        userId: WREN,
        cafeId: RETIRED,
        seasonId: AUTUMN,
        coffeeQuality: 3,
        ambiance: 4,
        workspaceFriendliness: 5,
        note: "Visited before it closed.",
        createdAt: "2026-11-20T18:00:00+00:00",
        authorName: "Wren",
      },
      expect.objectContaining({ id: "r-2", authorName: "Explorer" }),
    ]);
  });

  it("drops DRAFT-season cafés and reviews that RLS shows an admin (AC 6.1)", async () => {
    // The seasons query already excludes DRAFT, but an admin's cafes and
    // reviews reads still return rows from a DRAFT season.
    const DRAFT = "33333333-4444-4555-8666-777777777777";
    const DRAFT_CAFE = "44444444-5555-4666-8777-888888888888";
    const { client } = stampClient({
      cafes: {
        data: [
          ...CAFE_ROWS,
          { ...CAFE_ROWS[0], id: DRAFT_CAFE, season_id: DRAFT, sort_order: 0 },
        ],
        error: null,
      },
      reviews: {
        data: [
          {
            ...REVIEW_ROWS[1],
            id: "r-draft",
            cafe_id: DRAFT_CAFE,
            season_id: DRAFT,
            created_at: "2026-11-30T18:00:00+00:00",
          },
          ...REVIEW_ROWS,
        ],
        error: null,
      },
    });
    const data = await getStampData(client);

    expect(data.cafes.map((c) => c.id)).toEqual([CAFE_A, RETIRED]);
    expect(data.reviews.map((r) => r.id)).toEqual(["r-1", "r-2"]);
  });

  it.each(["seasons", "cafes", "reviews"])(
    "throws a DatabaseError with the code when %s fails",
    async (table) => {
      const { client } = stampClient({
        [table]: { data: null, error: { code: "42501", message: "denied" } },
      });
      await expect(getStampData(client)).rejects.toMatchObject({
        name: "DatabaseError",
        code: "42501",
      });
      await expect(getStampData(client)).rejects.toBeInstanceOf(DatabaseError);
    }
  );

  it("treats null result sets as empty", async () => {
    const data = await getStampData(
      fakeClient({
        seasons: { data: null, error: null },
        cafes: { data: null, error: null },
        reviews: { data: null, error: null },
      }).client
    );
    expect(data).toEqual({
      seasons: [],
      activeSeason: null,
      cafes: [],
      reviews: [],
    });
  });
});
