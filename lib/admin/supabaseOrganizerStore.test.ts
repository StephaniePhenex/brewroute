// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import { createSupabaseOrganizerStore } from "./supabaseOrganizerStore";

type Result = { data: unknown; error: unknown };

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const CAFE_ID = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";

const SEASON_COLUMNS =
  "id, name, theme, status, min_checkins, winner_count, public_seed, raffle_drawn_at, winners";
const CAFE_COLUMNS =
  "id, season_id, name, address, latitude, longitude, tags, sort_order, deleted_at";

const SEASON_ROW = {
  id: SEASON_ID,
  name: "Autumn Crawl",
  theme: "",
  status: "DRAFT",
  min_checkins: 3,
  winner_count: 2,
  public_seed: "AUTUMN-CRAWL-2026",
  raffle_drawn_at: null,
  winners: null,
};

const CAFE_ROW = {
  id: CAFE_ID,
  season_id: SEASON_ID,
  name: "Rosehip",
  address: "12 Water St",
  latitude: "49.2846",
  longitude: -123.1088,
  tags: ["quiet"],
  sort_order: 2,
  deleted_at: null,
};

const CAFE = {
  id: CAFE_ID,
  seasonId: SEASON_ID,
  name: "Rosehip",
  address: "12 Water St",
  latitude: 49.2846,
  longitude: -123.1088,
  tags: ["quiet"],
  sortOrder: 2,
  deletedAt: null,
};

/**
 * PostgREST builder fake: records every call; awaiting the chain (or
 * single/maybeSingle) yields the queued result. rpc resolves `rpcResult`.
 */
function fakeClient(result: Result, rpcResult: Result = result) {
  const calls: unknown[][] = [];
  const builder: Record<string, unknown> = {};
  for (const method of [
    "select",
    "insert",
    "update",
    "delete",
    "eq",
    "is",
    "not",
    "order",
    "limit",
  ]) {
    builder[method] = (...args: unknown[]) => (
      calls.push([method, ...args]),
      builder
    );
  }
  builder.single = async () => (calls.push(["single"]), result);
  builder.maybeSingle = async () => (calls.push(["maybeSingle"]), result);
  builder.then = (resolve: (r: Result) => unknown) => resolve(result);
  const from = vi.fn((table: string) => (calls.push(["from", table]), builder));
  const rpc = vi.fn(
    async (...args: unknown[]) => (calls.push(["rpc", ...args]), rpcResult)
  );
  const client = { from, rpc } as unknown as Parameters<
    typeof createSupabaseOrganizerStore
  >[0];
  return { client, calls };
}

const ok = (data: unknown): Result => ({ data, error: null });
const failed = (code: string): Result => ({
  data: null,
  error: { code, message: "denied" },
});

describe("createSupabaseOrganizerStore — seasons", () => {
  it("insertSeason inserts only the allowed columns and maps the row", async () => {
    const { client, calls } = fakeClient(ok(SEASON_ROW));
    const row = {
      name: "Autumn Crawl",
      theme: "",
      min_checkins: 3,
      winner_count: 2,
      public_seed: "AUTUMN-CRAWL-2026",
    };

    expect(
      await createSupabaseOrganizerStore(client).insertSeason(row)
    ).toEqual({
      id: SEASON_ID,
      name: "Autumn Crawl",
      theme: "",
      status: "DRAFT",
      minCheckins: 3,
      winnerCount: 2,
      publicSeed: "AUTUMN-CRAWL-2026",
      raffleDrawnAt: null,
      winners: [],
    });
    expect(calls).toEqual([
      ["from", "seasons"],
      ["insert", row],
      ["select", SEASON_COLUMNS],
      ["single"],
    ]);
  });

  it("getSeason reads one row by id, or null", async () => {
    const { client, calls } = fakeClient(ok(null));
    expect(
      await createSupabaseOrganizerStore(client).getSeason(SEASON_ID)
    ).toBeNull();
    expect(calls).toEqual([
      ["from", "seasons"],
      ["select", SEASON_COLUMNS],
      ["eq", "id", SEASON_ID],
      ["maybeSingle"],
    ]);
  });

  it("keeps drawn winners when they are a string array", async () => {
    const { client } = fakeClient(
      ok({
        ...SEASON_ROW,
        raffle_drawn_at: "2026-12-20T00:00:00+00:00",
        winners: ["u1", "u2"],
      })
    );
    expect(
      await createSupabaseOrganizerStore(client).getSeason(SEASON_ID)
    ).toMatchObject({
      raffleDrawnAt: "2026-12-20T00:00:00+00:00",
      winners: ["u1", "u2"],
    });
  });

  it("activateSeason calls the activate_season RPC and never updates status itself", async () => {
    const { client, calls } = fakeClient(ok(null), ok(null));
    await createSupabaseOrganizerStore(client).activateSeason(SEASON_ID);
    expect(calls).toEqual([
      ["rpc", "activate_season", { p_season_id: SEASON_ID }],
    ]);
  });

  it("activateSeason throws the RPC's error code (PT403 / PT404)", async () => {
    const { client } = fakeClient(ok(null), failed("PT404"));
    const error = await createSupabaseOrganizerStore(client)
      .activateSeason(SEASON_ID)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DatabaseError);
    expect(error).toMatchObject({ code: "PT404" });
  });
});

describe("createSupabaseOrganizerStore — cafés", () => {
  it("maxSortOrder reads the highest stop in the season, retired cafés included", async () => {
    const { client, calls } = fakeClient(ok({ sort_order: 7 }));
    expect(
      await createSupabaseOrganizerStore(client).maxSortOrder(SEASON_ID)
    ).toBe(7);
    // `cafes`, not `active_cafes`: retired rows still hold their stop number.
    expect(calls).toEqual([
      ["from", "cafes"],
      ["select", "sort_order"],
      ["eq", "season_id", SEASON_ID],
      ["order", "sort_order", { ascending: false }],
      ["limit", 1],
      ["maybeSingle"],
    ]);
  });

  it("maxSortOrder is null for an empty season", async () => {
    const { client } = fakeClient(ok(null));
    expect(
      await createSupabaseOrganizerStore(client).maxSortOrder(SEASON_ID)
    ).toBeNull();
  });

  it("insertCafe inserts and maps numeric coordinates to numbers", async () => {
    const { client, calls } = fakeClient(ok(CAFE_ROW));
    const row = {
      season_id: SEASON_ID,
      name: "Rosehip",
      address: "12 Water St",
      latitude: 49.2846,
      longitude: -123.1088,
      tags: ["quiet"],
      sort_order: 2,
    };
    expect(await createSupabaseOrganizerStore(client).insertCafe(row)).toEqual(
      CAFE
    );
    expect(calls).toEqual([
      ["from", "cafes"],
      ["insert", row],
      ["select", CAFE_COLUMNS],
      ["single"],
    ]);
  });

  it("updateLiveCafe only touches a live café", async () => {
    const { client, calls } = fakeClient(ok(CAFE_ROW));
    const fields = {
      name: "Rosehip",
      address: "12 Water St",
      latitude: 49.2846,
      longitude: -123.1088,
      tags: ["quiet"],
    };
    expect(
      await createSupabaseOrganizerStore(client).updateLiveCafe(CAFE_ID, fields)
    ).toEqual(CAFE);
    expect(calls).toEqual([
      ["from", "cafes"],
      ["update", fields],
      ["eq", "id", CAFE_ID],
      ["is", "deleted_at", null],
      ["select", CAFE_COLUMNS],
      ["maybeSingle"],
    ]);
  });

  it("setDeletedAt(timestamp) soft-deletes only a live café", async () => {
    const ts = "2026-12-04T20:00:00.000Z";
    const { client, calls } = fakeClient(ok({ ...CAFE_ROW, deleted_at: ts }));
    expect(
      await createSupabaseOrganizerStore(client).setDeletedAt(CAFE_ID, ts)
    ).toMatchObject({ deletedAt: ts });
    expect(calls).toEqual([
      ["from", "cafes"],
      ["update", { deleted_at: ts }],
      ["eq", "id", CAFE_ID],
      ["is", "deleted_at", null],
      ["select", CAFE_COLUMNS],
      ["maybeSingle"],
    ]);
  });

  it("setDeletedAt(null) restores only a retired café", async () => {
    const { client, calls } = fakeClient(ok(null));
    expect(
      await createSupabaseOrganizerStore(client).setDeletedAt(CAFE_ID, null)
    ).toBeNull();
    expect(calls).toEqual([
      ["from", "cafes"],
      ["update", { deleted_at: null }],
      ["eq", "id", CAFE_ID],
      ["not", "deleted_at", "is", null],
      ["select", CAFE_COLUMNS],
      ["maybeSingle"],
    ]);
  });

  it("getCafe reads retired cafés too", async () => {
    const { client, calls } = fakeClient(
      ok({ ...CAFE_ROW, deleted_at: "2026-11-01T00:00:00+00:00" })
    );
    expect(
      await createSupabaseOrganizerStore(client).getCafe(CAFE_ID)
    ).toMatchObject({ deletedAt: "2026-11-01T00:00:00+00:00" });
    expect(calls).toEqual([
      ["from", "cafes"],
      ["select", CAFE_COLUMNS],
      ["eq", "id", CAFE_ID],
      ["maybeSingle"],
    ]);
  });

  it("never issues a DELETE", async () => {
    const { client, calls } = fakeClient(ok(CAFE_ROW));
    const store = createSupabaseOrganizerStore(client);
    await store.setDeletedAt(CAFE_ID, "2026-12-04T20:00:00.000Z");
    await store.setDeletedAt(CAFE_ID, null);
    expect(calls.map((c) => c[0])).not.toContain("delete");
  });
});

describe("createSupabaseOrganizerStore — errors", () => {
  it.each([
    [
      "insertSeason",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.insertSeason({
          name: "abc",
          theme: "",
          min_checkins: 1,
          winner_count: 1,
          public_seed: "ABC-2026",
        }),
    ],
    [
      "getSeason",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.getSeason(SEASON_ID),
    ],
    [
      "maxSortOrder",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.maxSortOrder(SEASON_ID),
    ],
    [
      "insertCafe",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.insertCafe({
          season_id: SEASON_ID,
          name: "a",
          address: "b",
          latitude: 0,
          longitude: 0,
          tags: ["t"],
          sort_order: 0,
        }),
    ],
    [
      "updateLiveCafe",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.updateLiveCafe(CAFE_ID, {
          name: "a",
          address: "b",
          latitude: 0,
          longitude: 0,
          tags: ["t"],
        }),
    ],
    [
      "setDeletedAt",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.setDeletedAt(CAFE_ID, null),
    ],
    [
      "getCafe",
      (s: ReturnType<typeof createSupabaseOrganizerStore>) =>
        s.getCafe(CAFE_ID),
    ],
  ])("%s throws a DatabaseError carrying the code", async (_, run) => {
    const { client } = fakeClient(failed("42501"));
    const error = await run(createSupabaseOrganizerStore(client)).catch(
      (e: unknown) => e
    );
    expect(error).toBeInstanceOf(DatabaseError);
    expect(error).toMatchObject({ code: "42501" });
  });
});
