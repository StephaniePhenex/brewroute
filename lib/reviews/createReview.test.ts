// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { ExplorerSession } from "@/lib/types/explore";
import {
  createReview,
  DatabaseError,
  type CreateReviewDeps,
  type NewReviewRow,
  type ReviewStore,
} from "./createReview";

const CAFE = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";
const OTHER_CAFE = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SEASON = "11111111-2222-4333-8444-555555555555";
const USER = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const WREN: ExplorerSession = {
  userId: USER,
  displayName: "Wren",
  role: "USER",
};

function validInput(overrides: Record<string, unknown> = {}) {
  return {
    cafeId: CAFE,
    coffeeQuality: 4,
    ambiance: 5,
    workspaceFriendliness: 3,
    note: "  Bright <b>pour-over</b>, quiet back room.  ",
    ...overrides,
  };
}

/** In-memory store: live cafés in the ACTIVE season plus the user's history. */
function fakeStore({
  live = [CAFE, OTHER_CAFE],
  ownCafeIds = [] as string[],
  insertError,
}: {
  live?: string[];
  ownCafeIds?: string[];
  insertError?: DatabaseError;
} = {}) {
  const inserted: NewReviewRow[] = [];
  const store: ReviewStore = {
    findLiveCafe: vi.fn(async (cafeId: string) =>
      live.includes(cafeId) ? { id: cafeId, seasonId: SEASON } : null
    ),
    listOwnCafeIds: vi.fn(async () => [...ownCafeIds]),
    insertReview: vi.fn(async (row: NewReviewRow) => {
      if (insertError) throw insertError;
      inserted.push(row);
      return {
        id: "review-new",
        userId: USER,
        createdAt: "2026-12-01T20:00:00.000Z",
      };
    }),
  };
  return { store, inserted };
}

type DepsOverrides = Partial<Omit<CreateReviewDeps, "getStore">> & {
  store?: ReviewStore;
};

/** Deps plus a handle on the store that `getStore` hands out. */
function deps(
  overrides: DepsOverrides = {}
): CreateReviewDeps & { store: ReviewStore } {
  const { store = fakeStore().store, ...rest } = overrides;
  return {
    isSignedIn: vi.fn(async () => true),
    getSession: vi.fn(async () => WREN),
    logError: vi.fn(),
    ...rest,
    store,
    getStore: vi.fn(() => store),
  };
}

describe("createReview — the store is built only when needed", () => {
  it("never builds the store (or its Supabase client) when signed out", async () => {
    const d = deps({ isSignedIn: vi.fn(async () => false) });

    const result = await createReview(validInput(), d);

    expect(result.status).toBe(302);
    expect(d.getStore).not.toHaveBeenCalled();
  });

  it("never builds the store when validation fails", async () => {
    const d = deps();

    const result = await createReview(validInput({ ambiance: 0 }), d);

    expect(result.status).toBe(400);
    expect(d.getStore).not.toHaveBeenCalled();
  });

  it("maps a store that can't be built (e.g. missing env) to 500", async () => {
    const logError = vi.fn();
    const d = deps({ logError });
    d.getStore = vi.fn(() => {
      throw new Error("Missing environment variable: NEXT_PUBLIC_SUPABASE_URL");
    });

    const result = await createReview(validInput(), d);

    expect(result).toEqual({
      status: 500,
      formError: "Something went wrong. Please try again.",
    });
    expect(logError).toHaveBeenCalledWith("createReview.store", undefined);
  });
});

describe("createReview — signed out (AC 5.1)", () => {
  it("returns 302 to sign-in, coming back to that café", async () => {
    const d = deps({ isSignedIn: vi.fn(async () => false) });

    const result = await createReview(validInput(), d);

    expect(result).toEqual({
      status: 302,
      location: `/sign-in?redirect_url=${encodeURIComponent(`/?cafe=${CAFE}`)}`,
    });
    expect(d.getSession).not.toHaveBeenCalled();
    expect(d.store.insertReview).not.toHaveBeenCalled();
  });

  it("redirects before validating, so invalid input still goes to sign-in", async () => {
    const result = await createReview(
      validInput({ coffeeQuality: 9, note: "x" }),
      deps({ isSignedIn: vi.fn(async () => false) })
    );
    expect(result.status).toBe(302);
  });

  it.each([
    ["not a uuid", "c-1"],
    ["an injection attempt", "x&redirect_url=//evil.com"],
    ["missing", undefined],
  ])("returns to / when the cafeId is %s", async (_label, cafeId) => {
    const result = await createReview(
      { ...validInput(), cafeId },
      deps({ isSignedIn: vi.fn(async () => false) })
    );
    expect(result).toEqual({
      status: 302,
      location: "/sign-in?redirect_url=%2F",
    });
  });

  it("redirects when the session can't be loaded after sign-in", async () => {
    const d = deps({ getSession: vi.fn(async () => null) });
    const result = await createReview(validInput(), d);
    expect(result.status).toBe(302);
    expect(d.store.insertReview).not.toHaveBeenCalled();
  });
});

describe("createReview — validation (AC 5.2)", () => {
  it("returns 400 with field errors and never touches the database", async () => {
    const d = deps();

    const result = await createReview(
      validInput({ coffeeQuality: 0, note: "too short" }),
      d
    );

    expect(result).toEqual({
      status: 400,
      fieldErrors: {
        coffeeQuality: "Pick a score from 1 to 5.",
        note: "Write at least 10 characters.",
      },
    });
    expect(d.getSession).not.toHaveBeenCalled();
    expect(d.store.findLiveCafe).not.toHaveBeenCalled();
  });

  it.each([
    ["retired", [OTHER_CAFE]],
    ["not in the active season, or no season is active", []],
  ])("returns 400 with a form error when the café is %s", async (_l, live) => {
    const { store } = fakeStore({ live });
    const result = await createReview(validInput(), deps({ store }));

    expect(result).toEqual({
      status: 400,
      fieldErrors: {},
      formError: "This café isn't open for check-ins this season.",
    });
    expect(store.insertReview).not.toHaveBeenCalled();
  });
});

describe("createReview — success (AC 5.3, 5.5)", () => {
  it("returns 201 on a first check-in with firstStamp and the new count", async () => {
    const { store } = fakeStore({ ownCafeIds: [OTHER_CAFE] });

    const result = await createReview(validInput(), deps({ store }));

    expect(result).toEqual({
      status: 201,
      firstStamp: true,
      uniqueCafes: 2,
      review: {
        id: "review-new",
        userId: USER,
        cafeId: CAFE,
        seasonId: SEASON,
        coffeeQuality: 4,
        ambiance: 5,
        workspaceFriendliness: 3,
        note: "Bright bpour-over/b, quiet back room.",
        createdAt: "2026-12-01T20:00:00.000Z",
        authorName: "Wren",
      },
    });
    expect(store.listOwnCafeIds).toHaveBeenCalledWith(USER, SEASON);
  });

  it("stores the sanitized note on the café's own (active) season", async () => {
    const { store, inserted } = fakeStore();
    await createReview(
      validInput({ seasonId: "client-chosen" }),
      deps({ store })
    );

    expect(inserted).toEqual([
      {
        cafeId: CAFE,
        seasonId: SEASON,
        coffeeQuality: 4,
        ambiance: 5,
        workspaceFriendliness: 3,
        note: "Bright bpour-over/b, quiet back room.",
      },
    ]);
  });

  it("AC 5.5: a repeat review is 201 without a new stamp or a higher count", async () => {
    const { store } = fakeStore({ ownCafeIds: [CAFE, CAFE, OTHER_CAFE] });

    const result = await createReview(validInput(), deps({ store }));

    expect(result).toMatchObject({
      status: 201,
      firstStamp: false,
      uniqueCafes: 2,
    });
  });

  it("counts the first ever check-in as 1", async () => {
    const result = await createReview(validInput(), deps());
    expect(result).toMatchObject({
      status: 201,
      firstStamp: true,
      uniqueCafes: 1,
    });
  });
});

describe("createReview — database errors", () => {
  it("maps 42501 (RLS) to 403", async () => {
    const { store } = fakeStore({
      insertError: new DatabaseError("42501", "permission denied"),
    });
    const logError = vi.fn();

    const result = await createReview(validInput(), deps({ store, logError }));

    expect(result).toEqual({
      status: 403,
      formError: "You can't check in here right now.",
    });
    expect(logError).toHaveBeenCalledWith("createReview.insert", "42501");
  });

  it.each(["23503", "23514"])(
    "maps constraint error %s to 400 with a form error",
    async (code) => {
      const { store } = fakeStore({
        insertError: new DatabaseError(code, "violates constraint"),
      });
      const result = await createReview(validInput(), deps({ store }));
      expect(result).toEqual({
        status: 400,
        fieldErrors: {},
        formError: "This café isn't open for check-ins this season.",
      });
    }
  );

  it("maps an unknown database error to 500 and logs only the code", async () => {
    const { store } = fakeStore({
      insertError: new DatabaseError("XX000", "internal: secret detail"),
    });
    const logError = vi.fn();

    const result = await createReview(validInput(), deps({ store, logError }));

    expect(result).toEqual({
      status: 500,
      formError: "Something went wrong. Please try again.",
    });
    expect(logError).toHaveBeenCalledWith("createReview.insert", "XX000");
    expect(JSON.stringify(logError.mock.calls)).not.toContain(USER);
    expect(JSON.stringify(logError.mock.calls)).not.toContain("pour-over");
  });

  it("maps a failure while loading the session to 403 or 500 the same way", async () => {
    const denied = await createReview(
      validInput(),
      deps({
        getSession: vi.fn(async () => {
          throw new DatabaseError("42501", "jwt rejected");
        }),
      })
    );
    expect(denied.status).toBe(403);

    const broken = await createReview(
      validInput(),
      deps({
        getSession: vi.fn(async () => {
          throw new Error("network down");
        }),
      })
    );
    expect(broken).toEqual({
      status: 500,
      formError: "Something went wrong. Please try again.",
    });
  });

  it("uses console.error when no logger is passed", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { store } = fakeStore({
      insertError: new DatabaseError(undefined, "boom"),
    });

    const result = await createReview(validInput(), {
      isSignedIn: async () => true,
      getSession: async () => WREN,
      getStore: () => store,
    });

    expect(result.status).toBe(500);
    expect(spy).toHaveBeenCalledWith(
      "[createReview.insert] failed (code unknown)"
    );
    spy.mockRestore();
  });
});
