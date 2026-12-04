// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { DatabaseError } from "./createReview";
import { createSupabaseReviewStore } from "./supabaseReviewStore";

type Result = { data: unknown; error: unknown };

/**
 * Minimal PostgREST query-builder fake: every call is recorded, chaining
 * returns the same builder, and awaiting it (or maybeSingle/single) yields
 * the queued result for that table.
 */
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
      insert: (...args: unknown[]) => (
        calls.push(["insert", ...args]),
        builder
      ),
      eq: (...args: unknown[]) => (calls.push(["eq", ...args]), builder),
      maybeSingle: async () => (calls.push(["maybeSingle"]), result),
      single: async () => (calls.push(["single"]), result),
      then: (resolve: (r: Result) => unknown) => resolve(result),
    };
    return builder;
  });
  const client = { from } as unknown as Parameters<
    typeof createSupabaseReviewStore
  >[0];
  return { client, calls };
}

describe("createSupabaseReviewStore", () => {
  it("findLiveCafe reads active_cafes by id", async () => {
    const { client, calls } = fakeClient({
      active_cafes: { data: { id: "c1", season_id: "s1" }, error: null },
    });

    expect(await createSupabaseReviewStore(client).findLiveCafe("c1")).toEqual({
      id: "c1",
      seasonId: "s1",
    });
    expect(calls).toEqual([
      ["from", "active_cafes"],
      ["select", "id, season_id"],
      ["eq", "id", "c1"],
      ["maybeSingle"],
    ]);
  });

  it("findLiveCafe returns null when the café isn't live", async () => {
    const { client } = fakeClient({
      active_cafes: { data: null, error: null },
    });
    expect(
      await createSupabaseReviewStore(client).findLiveCafe("c9")
    ).toBeNull();
  });

  it("listOwnCafeIds filters by user and season", async () => {
    const { client, calls } = fakeClient({
      reviews: {
        data: [{ cafe_id: "c1" }, { cafe_id: "c2" }, { cafe_id: "c1" }],
        error: null,
      },
    });

    expect(
      await createSupabaseReviewStore(client).listOwnCafeIds("u1", "s1")
    ).toEqual(["c1", "c2", "c1"]);
    expect(calls).toEqual([
      ["from", "reviews"],
      ["select", "cafe_id"],
      ["eq", "user_id", "u1"],
      ["eq", "season_id", "s1"],
    ]);
  });

  it("listOwnCafeIds treats null data as no reviews", async () => {
    const { client } = fakeClient({ reviews: { data: null, error: null } });
    expect(
      await createSupabaseReviewStore(client).listOwnCafeIds("u1", "s1")
    ).toEqual([]);
  });

  it("insertReview never sends user_id, so the column default (the caller) applies", async () => {
    const { client, calls } = fakeClient({
      reviews: {
        data: { id: "r1", user_id: "u1", created_at: "2026-12-01T20:00:00Z" },
        error: null,
      },
    });

    const inserted = await createSupabaseReviewStore(client).insertReview({
      cafeId: "c1",
      seasonId: "s1",
      coffeeQuality: 4,
      ambiance: 5,
      workspaceFriendliness: 3,
      note: "A careful tasting note.",
    });

    expect(inserted).toEqual({
      id: "r1",
      userId: "u1",
      createdAt: "2026-12-01T20:00:00Z",
    });
    expect(calls).toEqual([
      ["from", "reviews"],
      [
        "insert",
        {
          cafe_id: "c1",
          season_id: "s1",
          coffee_quality: 4,
          ambiance: 5,
          workspace_friendliness: 3,
          note: "A careful tasting note.",
        },
      ],
      ["select", "id, user_id, created_at"],
      ["single"],
    ]);
  });

  it.each([
    ["findLiveCafe", "active_cafes"],
    ["listOwnCafeIds", "reviews"],
    ["insertReview", "reviews"],
  ] as const)(
    "%s throws a DatabaseError with the code",
    async (method, table) => {
      const { client } = fakeClient({
        [table]: { data: null, error: { code: "42501", message: "denied" } },
      });
      const store = createSupabaseReviewStore(client);
      const call =
        method === "findLiveCafe"
          ? store.findLiveCafe("c1")
          : method === "listOwnCafeIds"
            ? store.listOwnCafeIds("u1", "s1")
            : store.insertReview({
                cafeId: "c1",
                seasonId: "s1",
                coffeeQuality: 1,
                ambiance: 1,
                workspaceFriendliness: 1,
                note: "A careful tasting note.",
              });

      const error = await call.catch((e: unknown) => e);
      expect(error).toBeInstanceOf(DatabaseError);
      expect(error).toMatchObject({ code: "42501" });
    }
  );
});
