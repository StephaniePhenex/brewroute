// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import {
  CONCIERGE_RATE_LIMIT_BUCKET,
  consumeConciergeRateLimit,
  createSupabaseConciergeSource,
  getActiveSeasonId,
} from "./supabaseSource";

type Result = { data: unknown; error: unknown };

/** Records every builder call; awaiting the builder yields the table's result. */
function fakeClient(results: Record<string, Result>) {
  const calls: Array<[string, ...unknown[]]> = [];
  const from = vi.fn((table: string) => {
    calls.push(["from", table]);
    const result = results[table] ?? { data: null, error: null };
    const builder = {
      select: (...args: unknown[]) => (
        calls.push(["select", ...args]),
        builder
      ),
      eq: (...args: unknown[]) => (calls.push(["eq", ...args]), builder),
      in: (...args: unknown[]) => (calls.push(["in", ...args]), builder),
      order: (...args: unknown[]) => (calls.push(["order", ...args]), builder),
      maybeSingle: async () => (calls.push(["maybeSingle"]), result),
      then: (resolve: (r: Result) => unknown) => resolve(result),
    };
    return builder;
  });
  const client = { from } as unknown as Parameters<
    typeof createSupabaseConciergeSource
  >[0];
  return { client, calls };
}

describe("getActiveSeasonId", () => {
  it("reads the single ACTIVE season's id", async () => {
    const { client, calls } = fakeClient({
      seasons: { data: { id: "s1" }, error: null },
    });
    expect(await getActiveSeasonId(client)).toBe("s1");
    expect(calls).toEqual([
      ["from", "seasons"],
      ["select", "id"],
      ["eq", "status", "ACTIVE"],
      ["maybeSingle"],
    ]);
  });

  it("returns null when no season is ACTIVE", async () => {
    const { client } = fakeClient({ seasons: { data: null, error: null } });
    expect(await getActiveSeasonId(client)).toBeNull();
  });

  it("throws a DatabaseError with the PostgREST code", async () => {
    const { client } = fakeClient({
      seasons: { data: null, error: { code: "08006", message: "down" } },
    });
    await expect(getActiveSeasonId(client)).rejects.toEqual(
      new DatabaseError("08006", "down")
    );
  });
});

describe("createSupabaseConciergeSource", () => {
  it("listLiveCafes reads active_cafes for the season in stop order, as numbers", async () => {
    const { client, calls } = fakeClient({
      active_cafes: {
        data: [
          {
            id: "c1",
            season_id: "s1",
            name: "Paper Lantern",
            address: "1 Granville St",
            latitude: "49.2827",
            longitude: "-123.1207",
            tags: ["Jazz"],
            sort_order: 0,
            deleted_at: null,
          },
        ],
        error: null,
      },
    });
    const cafes =
      await createSupabaseConciergeSource(client).listLiveCafes("s1");
    expect(cafes).toEqual([
      {
        id: "c1",
        seasonId: "s1",
        name: "Paper Lantern",
        address: "1 Granville St",
        latitude: 49.2827,
        longitude: -123.1207,
        tags: ["Jazz"],
        sortOrder: 0,
        deletedAt: null,
      },
    ]);
    expect(calls).toContainEqual(["from", "active_cafes"]);
    expect(calls).toContainEqual(["eq", "season_id", "s1"]);
    expect(calls).toContainEqual(["order", "sort_order", { ascending: true }]);
  });

  it("listReviews reads those cafés' reviews newest first", async () => {
    const { client, calls } = fakeClient({
      reviews: {
        data: [
          {
            id: "r1",
            user_id: "u1",
            cafe_id: "c1",
            season_id: "s1",
            coffee_quality: 5,
            ambiance: 4,
            workspace_friendliness: 3,
            note: "Quiet corner, fruity pour-over.",
            created_at: "2026-11-30T20:00:00.000Z",
            users: { display_name: "Wren" },
          },
          {
            id: "r2",
            user_id: "u2",
            cafe_id: "c1",
            season_id: "s1",
            coffee_quality: 3,
            ambiance: 3,
            workspace_friendliness: 3,
            note: "Fine espresso, loud room.",
            created_at: "2026-11-29T20:00:00.000Z",
            users: null,
          },
        ],
        error: null,
      },
    });
    const reviews = await createSupabaseConciergeSource(client).listReviews([
      "c1",
    ]);
    // Only what scoring and citations need: no user ids or names.
    expect(reviews[0]).toEqual({
      cafeId: "c1",
      note: "Quiet corner, fruity pour-over.",
      createdAt: "2026-11-30T20:00:00.000Z",
      coffeeQuality: 5,
      ambiance: 4,
      workspaceFriendliness: 3,
    });
    expect(reviews).toHaveLength(2);
    expect(calls).toContainEqual([
      "select",
      "cafe_id, note, created_at, coffee_quality, ambiance, workspace_friendliness",
    ]);
    expect(calls).toContainEqual(["in", "cafe_id", ["c1"]]);
    expect(calls).toContainEqual(["order", "created_at", { ascending: false }]);
  });

  it("returns empty lists for null data", async () => {
    const { client } = fakeClient({});
    const source = createSupabaseConciergeSource(client);
    expect(await source.listLiveCafes("s1")).toEqual([]);
    expect(await source.listReviews(["c1"])).toEqual([]);
  });

  it("throws DatabaseErrors from either query", async () => {
    const error = { code: "57014", message: "timeout" };
    const { client } = fakeClient({
      active_cafes: { data: null, error },
      reviews: { data: null, error },
    });
    const source = createSupabaseConciergeSource(client);
    await expect(source.listLiveCafes("s1")).rejects.toBeInstanceOf(
      DatabaseError
    );
    await expect(source.listReviews(["c1"])).rejects.toMatchObject({
      code: "57014",
    });
  });
});

describe("consumeConciergeRateLimit (Issue #31)", () => {
  function rpcClient(result: Result) {
    const rpc = vi.fn(async () => result);
    const client = { rpc } as unknown as Parameters<
      typeof consumeConciergeRateLimit
    >[0];
    return { client, rpc };
  }

  it("spends one call from the concierge_plan bucket, with no user id", async () => {
    const { client, rpc } = rpcClient({
      data: [{ allowed: true, remaining: 9, retry_after_seconds: 0 }],
      error: null,
    });
    expect(await consumeConciergeRateLimit(client)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    expect(CONCIERGE_RATE_LIMIT_BUCKET).toBe("concierge_plan");
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", {
      p_bucket: "concierge_plan",
    });
  });

  it("reports a denied call with its retry-after", async () => {
    const { client } = rpcClient({
      data: [{ allowed: false, remaining: 0, retry_after_seconds: 412 }],
      error: null,
    });
    expect(await consumeConciergeRateLimit(client)).toEqual({
      allowed: false,
      retryAfterSeconds: 412,
    });
  });

  it("throws a DatabaseError with the PostgREST code", async () => {
    const { client } = rpcClient({
      data: null,
      error: { code: "42501", message: "no users row" },
    });
    await expect(consumeConciergeRateLimit(client)).rejects.toEqual(
      new DatabaseError("42501", "no users row")
    );
  });

  it("throws when the RPC returns no row", async () => {
    const { client } = rpcClient({ data: [], error: null });
    await expect(consumeConciergeRateLimit(client)).rejects.toBeInstanceOf(
      DatabaseError
    );
  });
});
