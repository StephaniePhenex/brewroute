// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInLocation } from "@/lib/auth/rbac";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { ExplorerSession } from "@/lib/types/explore";
import {
  createSupabaseDeleteStore,
  deleteReview,
  type DeleteReviewDeps,
  type DeleteReviewStore,
} from "./deleteReview";

const REVIEW_ID = "5b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const WREN: ExplorerSession = {
  userId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  displayName: "Wren",
  role: "USER",
};
const MIKA_ID = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";

function fakeStore() {
  return {
    findReview: vi.fn<DeleteReviewStore["findReview"]>(async () => ({
      userId: WREN.userId,
      seasonId: SEASON_ID,
    })),
    deleteReview: vi.fn<DeleteReviewStore["deleteReview"]>(async () => 1),
    listOwnCafeIds: vi.fn<DeleteReviewStore["listOwnCafeIds"]>(async () => [
      "c-1",
      "c-2",
      "c-1",
    ]),
  };
}

let store: ReturnType<typeof fakeStore>;
let deps: DeleteReviewDeps & {
  getStore: ReturnType<typeof vi.fn<DeleteReviewDeps["getStore"]>>;
  logError: ReturnType<typeof vi.fn<NonNullable<DeleteReviewDeps["logError"]>>>;
};

beforeEach(() => {
  store = fakeStore();
  deps = {
    isSignedIn: vi.fn(async () => true),
    getSession: vi.fn(async () => WREN),
    getStore: vi.fn<DeleteReviewDeps["getStore"]>(() => store),
    logError: vi.fn<NonNullable<DeleteReviewDeps["logError"]>>(),
  };
});

describe("deleteReview — AC 6.4 sign-in", () => {
  it("302s a signed-out delete to Google sign-in, back to /stamp, without touching Supabase", async () => {
    deps.isSignedIn = vi.fn(async () => false);
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toEqual({
      status: 302,
      location: signInLocation("/stamp"),
    });
    expect(deps.getStore).not.toHaveBeenCalled();
  });

  it("302s when the session has no users row", async () => {
    deps.getSession = vi.fn(async () => null);
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 302,
    });
    expect(store.deleteReview).not.toHaveBeenCalled();
  });
});

describe("deleteReview — validation", () => {
  it.each([
    undefined,
    null,
    "r-1",
    {},
    { reviewId: 42 },
    { reviewId: "not-a-uuid" },
  ])("400s on a bad review id (%j)", async (input) => {
    expect(await deleteReview(input, deps)).toMatchObject({ status: 400 });
    expect(deps.getStore).not.toHaveBeenCalled();
  });
});

describe("deleteReview — AC 6.3 own review", () => {
  it("200s, deletes the row and recomputes unique cafés for that season", async () => {
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toEqual({
      status: 200,
      reviewId: REVIEW_ID,
      uniqueCafes: 2,
    });
    expect(store.deleteReview).toHaveBeenCalledWith(REVIEW_ID);
    expect(store.listOwnCafeIds).toHaveBeenCalledWith(WREN.userId, SEASON_ID);
  });
});

describe("deleteReview — AC 6.4 someone else's review", () => {
  it("403s without deleting when the review belongs to another user", async () => {
    store.findReview.mockResolvedValue({
      userId: MIKA_ID,
      seasonId: SEASON_ID,
    });
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 403,
    });
    expect(store.deleteReview).not.toHaveBeenCalled();
    // A09: the denial is logged, with no ids.
    expect(deps.logError).toHaveBeenCalledWith(
      "deleteReview.forbidden",
      undefined
    );
  });

  it("403s when RLS deletes nothing", async () => {
    store.deleteReview.mockResolvedValue(0);
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 403,
    });
  });

  it("403s on a Postgres permission error", async () => {
    store.deleteReview.mockRejectedValue(new DatabaseError("42501", "denied"));
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 403,
    });
  });
});

describe("deleteReview — failures", () => {
  it("404s when the review is already gone", async () => {
    store.findReview.mockResolvedValue(null);
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 404,
    });
    expect(store.deleteReview).not.toHaveBeenCalled();
  });

  it("500s on other errors and logs only the step and code", async () => {
    store.findReview.mockRejectedValue(new DatabaseError("XX000", "boom"));
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 500,
    });
    expect(deps.logError).toHaveBeenCalledWith("deleteReview.find", "XX000");
  });

  it("500s when the store cannot be built", async () => {
    deps.getStore.mockImplementation(() => {
      throw new Error("missing env");
    });
    expect(await deleteReview({ reviewId: REVIEW_ID }, deps)).toMatchObject({
      status: 500,
    });
    expect(deps.logError).toHaveBeenCalledWith("deleteReview.store", undefined);
  });

  it("falls back to console.error without a logger", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    store.findReview.mockRejectedValue(new Error("boom"));
    const { logError: _unused, ...noLogger } = deps;
    void _unused;
    await deleteReview({ reviewId: REVIEW_ID }, noLogger);
    expect(spy).toHaveBeenCalledWith(
      "[deleteReview.find] failed (code unknown)"
    );
    spy.mockRestore();
  });
});

type Result = { data: unknown; error: unknown };

/** PostgREST builder fake: records calls; awaiting resolves its result. */
function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const builder = {
    select: (...a: unknown[]) => (calls.push(["select", ...a]), builder),
    delete: (...a: unknown[]) => (calls.push(["delete", ...a]), builder),
    eq: (...a: unknown[]) => (calls.push(["eq", ...a]), builder),
    maybeSingle: async () => (calls.push(["maybeSingle"]), result),
    then: (resolve: (r: Result) => unknown) => resolve(result),
  };
  const from = (table: string) => (calls.push(["from", table]), builder);
  const client = { from } as unknown as Parameters<
    typeof createSupabaseDeleteStore
  >[0];
  return { client, calls };
}

describe("createSupabaseDeleteStore", () => {
  it("findReview reads the owner and season", async () => {
    const { client, calls } = fakeClient({
      data: { user_id: WREN.userId, season_id: SEASON_ID },
      error: null,
    });
    expect(await createSupabaseDeleteStore(client).findReview("r1")).toEqual({
      userId: WREN.userId,
      seasonId: SEASON_ID,
    });
    expect(calls).toEqual([
      ["from", "reviews"],
      ["select", "user_id, season_id"],
      ["eq", "id", "r1"],
      ["maybeSingle"],
    ]);
  });

  it("findReview returns null when nothing matches", async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await createSupabaseDeleteStore(client).findReview("r1")).toBeNull();
  });

  it("deleteReview returns how many rows RLS let through", async () => {
    const { client, calls } = fakeClient({ data: [{ id: "r1" }], error: null });
    expect(await createSupabaseDeleteStore(client).deleteReview("r1")).toBe(1);
    expect(calls).toEqual([
      ["from", "reviews"],
      ["delete"],
      ["eq", "id", "r1"],
      ["select", "id"],
    ]);
    const empty = fakeClient({ data: null, error: null });
    expect(
      await createSupabaseDeleteStore(empty.client).deleteReview("r1")
    ).toBe(0);
  });

  it("listOwnCafeIds reads the user's cafés in the season", async () => {
    const { client } = fakeClient({
      data: [{ cafe_id: "c1" }, { cafe_id: "c2" }],
      error: null,
    });
    expect(
      await createSupabaseDeleteStore(client).listOwnCafeIds("u1", "s1")
    ).toEqual(["c1", "c2"]);
  });

  it.each(["findReview", "deleteReview"] as const)(
    "%s throws a DatabaseError with the code",
    async (method) => {
      const { client } = fakeClient({
        data: null,
        error: { code: "42501", message: "denied" },
      });
      await expect(
        createSupabaseDeleteStore(client)[method]("r1")
      ).rejects.toMatchObject({ name: "DatabaseError", code: "42501" });
    }
  );
});
