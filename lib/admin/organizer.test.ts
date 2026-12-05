// @vitest-environment node
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { AdminSeason } from "@/lib/queries/admin";
import type { Cafe, ExplorerSession } from "@/lib/types/explore";
import {
  createOrganizerActions,
  type OrganizerDeps,
  type OrganizerStore,
} from "./organizer";

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const CAFE_ID = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";
const NOW = new Date("2026-12-04T20:00:00.000Z");

const ADMIN: ExplorerSession = {
  userId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  displayName: "Ada Organizer",
  role: "ADMIN",
};
const USER: ExplorerSession = { ...ADMIN, role: "USER" };

const SEASON: AdminSeason = {
  id: SEASON_ID,
  name: "Autumn Crawl",
  theme: "Quiet corners",
  status: "DRAFT",
  minCheckins: 3,
  winnerCount: 2,
  publicSeed: "AUTUMN-CRAWL-2026",
  raffleDrawnAt: null,
  winners: [],
};

const CAFE: Cafe = {
  id: CAFE_ID,
  seasonId: SEASON_ID,
  name: "Rosehip Espresso Bar",
  address: "12 Water St",
  latitude: 49.2846,
  longitude: -123.1088,
  tags: ["quiet"],
  sortOrder: 2,
  deletedAt: null,
};
const RETIRED: Cafe = { ...CAFE, deletedAt: "2026-11-01T00:00:00.000Z" };

const SEASON_INPUT = {
  name: "Autumn Crawl",
  theme: "Quiet corners",
  minCheckins: 3,
  winnerCount: 2,
};
const CAFE_INPUT = {
  name: "Rosehip Espresso Bar",
  address: "12 Water St",
  latitude: 49.2846,
  longitude: -123.1088,
  tags: ["quiet"],
};

type MockStore = { [K in keyof OrganizerStore]: Mock<OrganizerStore[K]> };

function fakeStore(): MockStore {
  return {
    insertSeason: vi.fn(async () => SEASON),
    getSeason: vi.fn(async () => SEASON),
    activateSeason: vi.fn(async () => undefined),
    maxSortOrder: vi.fn(async () => 1),
    insertCafe: vi.fn(async () => CAFE),
    updateLiveCafe: vi.fn(async () => CAFE),
    setDeletedAt: vi.fn(async () => CAFE),
    getCafe: vi.fn(async () => CAFE),
  };
}

type MockDeps = Omit<OrganizerDeps, "logError"> & {
  isSignedIn: Mock<OrganizerDeps["isSignedIn"]>;
  getSession: Mock<OrganizerDeps["getSession"]>;
  getStore: Mock<OrganizerDeps["getStore"]>;
  logError: Mock<NonNullable<OrganizerDeps["logError"]>>;
};

let store: MockStore;
let deps: MockDeps;

beforeEach(() => {
  store = fakeStore();
  deps = {
    isSignedIn: vi.fn(async () => true),
    getSession: vi.fn<OrganizerDeps["getSession"]>(async () => ADMIN),
    getStore: vi.fn(() => store),
    now: () => NOW,
    logError: vi.fn(),
  };
});

const actions = () => createOrganizerActions(deps);
const dbError = (code: string) => new DatabaseError(code, `boom ${code}`);

function expectNoDatabaseWork() {
  expect(deps.getStore).not.toHaveBeenCalled();
  for (const fn of Object.values(store)) expect(fn).not.toHaveBeenCalled();
}

/** Every action with valid arguments, for the shared auth checks. */
const ALL: Array<[string, () => Promise<{ status: number }>]> = [
  ["createSeason", () => actions().createSeason(SEASON_INPUT)],
  ["setActiveSeason", () => actions().setActiveSeason(SEASON_ID)],
  ["createCafe", () => actions().createCafe(SEASON_ID, CAFE_INPUT)],
  ["updateCafe", () => actions().updateCafe(CAFE_ID, CAFE_INPUT)],
  ["softDeleteCafe", () => actions().softDeleteCafe(CAFE_ID)],
  ["restoreCafe", () => actions().restoreCafe(CAFE_ID)],
];

describe("organizer authorization (AC 1.1)", () => {
  it.each(ALL)(
    "%s: signed out → 403 without any database work",
    async (_, run) => {
      deps.isSignedIn.mockResolvedValue(false);
      expect(await run()).toMatchObject({ status: 403 });
      expect(deps.getSession).not.toHaveBeenCalled();
      expectNoDatabaseWork();
    }
  );

  it.each(ALL)(
    "%s: users.role USER → 403 and nothing written",
    async (_, run) => {
      deps.getSession.mockResolvedValue(USER);
      expect(await run()).toMatchObject({
        status: 403,
        formError: expect.any(String),
      });
      expectNoDatabaseWork();
    }
  );

  it.each(ALL)("%s: no users row → 403", async (_, run) => {
    deps.getSession.mockResolvedValue(null);
    expect(await run()).toMatchObject({ status: 403 });
    expectNoDatabaseWork();
  });

  it.each(ALL)(
    "%s: a failing session lookup → 500, logged by code only",
    async (_, run) => {
      deps.getSession.mockRejectedValue(dbError("08006"));
      expect(await run()).toMatchObject({ status: 500 });
      expect(deps.logError).toHaveBeenCalledWith(expect.any(String), "08006");
    }
  );

  it.each(ALL)("%s: RLS denial (42501) → 403", async (name, run) => {
    for (const fn of Object.values(store))
      fn.mockRejectedValue(dbError("42501"));
    // Lifecycle and update reach the store through one method each; make
    // sure whichever runs first is denied.
    expect(await run(), name).toMatchObject({ status: 403 });
  });

  it.each(ALL)(
    "%s: unknown database error → 500 without leaking details",
    async (_, run) => {
      for (const fn of Object.values(store))
        fn.mockRejectedValue(dbError("XX000"));
      const result = await run();
      expect(result).toMatchObject({ status: 500 });
      expect(JSON.stringify(result)).not.toMatch(/boom|XX000/);
      expect(deps.logError).toHaveBeenCalledWith(expect.any(String), "XX000");
    }
  );
});

describe("createSeason (AC 1.3–1.5)", () => {
  it("inserts a DRAFT season with the default seed and returns 201", async () => {
    const result = await actions().createSeason({
      ...SEASON_INPUT,
      name: "  <b>Autumn</b> Crawl ",
    });

    expect(result).toEqual({ status: 201, season: SEASON });
    expect(store.insertSeason).toHaveBeenCalledExactlyOnceWith({
      name: "bAutumn/b Crawl",
      theme: "Quiet corners",
      min_checkins: 3,
      winner_count: 2,
      public_seed: "BAUTUMN-B-CRAWL-2026",
    });
  });

  it("never sends status or a client seed", async () => {
    await actions().createSeason({
      ...SEASON_INPUT,
      status: "ACTIVE",
      publicSeed: "rigged",
    } as never);
    const row = store.insertSeason.mock.calls[0]![0];
    expect(row).not.toHaveProperty("status");
    expect(row.public_seed).toBe("AUTUMN-CRAWL-2026");
  });

  it("uses the clock's UTC year for the seed", async () => {
    deps.now = () => new Date("2027-01-01T00:30:00.000Z");
    await actions().createSeason(SEASON_INPUT);
    expect(store.insertSeason.mock.calls[0]![0].public_seed).toBe(
      "AUTUMN-CRAWL-2027"
    );
  });

  it("returns 400 field errors before any session or database work (AC 1.3, 1.4)", async () => {
    const result = await actions().createSeason({
      name: "ab",
      theme: "",
      minCheckins: Number.NaN,
      winnerCount: 0,
    });
    expect(result).toEqual({
      status: 400,
      fieldErrors: {
        name: expect.any(String),
        minCheckins: expect.any(String),
        winnerCount: expect.any(String),
      },
    });
    expect(deps.getSession).not.toHaveBeenCalled();
    expectNoDatabaseWork();
  });

  it("maps a CHECK violation (23514) to 400 with a form error", async () => {
    store.insertSeason.mockRejectedValue(dbError("23514"));
    expect(await actions().createSeason(SEASON_INPUT)).toEqual({
      status: 400,
      fieldErrors: {},
      formError: expect.any(String),
    });
  });
});

describe("setActiveSeason (AC 1.6, ADR-2)", () => {
  it("activates through the RPC only, then returns the ACTIVE row", async () => {
    const active = { ...SEASON, status: "ACTIVE" as const };
    store.getSeason.mockResolvedValue(active);

    expect(await actions().setActiveSeason(SEASON_ID)).toEqual({
      status: 200,
      season: active,
    });
    expect(store.activateSeason).toHaveBeenCalledExactlyOnceWith(SEASON_ID);
    expect(store.activateSeason.mock.invocationCallOrder[0]).toBeLessThan(
      store.getSeason.mock.invocationCallOrder[0]!
    );
    // No other writer is involved: status is never set directly.
    expect(store.insertSeason).not.toHaveBeenCalled();
  });

  it.each(["", "not-a-uuid", "11111111222243338444555555555555"])(
    "returns 404 for the invalid id %j without database work",
    async (id) => {
      expect(await actions().setActiveSeason(id)).toMatchObject({
        status: 404,
      });
      expect(deps.getSession).not.toHaveBeenCalled();
      expectNoDatabaseWork();
    }
  );

  it("maps PT403 from activate_season to 403", async () => {
    store.activateSeason.mockRejectedValue(dbError("PT403"));
    expect(await actions().setActiveSeason(SEASON_ID)).toMatchObject({
      status: 403,
    });
  });

  it("maps PT404 from activate_season to 404", async () => {
    store.activateSeason.mockRejectedValue(dbError("PT404"));
    expect(await actions().setActiveSeason(SEASON_ID)).toMatchObject({
      status: 404,
    });
    expect(store.getSeason).not.toHaveBeenCalled();
  });

  it("returns 404 when the row can't be read back", async () => {
    store.getSeason.mockResolvedValue(null);
    expect(await actions().setActiveSeason(SEASON_ID)).toMatchObject({
      status: 404,
    });
  });

  it("returns 500 when the RPC fails for another reason (e.g. lock timeout)", async () => {
    store.activateSeason.mockRejectedValue(dbError("55P03"));
    expect(await actions().setActiveSeason(SEASON_ID)).toMatchObject({
      status: 500,
    });
    expect(deps.logError).toHaveBeenCalledWith(
      "setActiveSeason.activate",
      "55P03"
    );
  });
});

describe("createCafe (AC 2.2, 2.3, 2.8)", () => {
  it("adds the café after the last stop and returns 201", async () => {
    store.maxSortOrder.mockResolvedValue(4);

    expect(await actions().createCafe(SEASON_ID, CAFE_INPUT)).toEqual({
      status: 201,
      cafe: CAFE,
    });
    expect(store.maxSortOrder).toHaveBeenCalledWith(SEASON_ID);
    expect(store.insertCafe).toHaveBeenCalledExactlyOnceWith({
      ...CAFE_INPUT,
      season_id: SEASON_ID,
      sort_order: 5,
    });
  });

  it("starts at stop 0 in an empty season", async () => {
    store.maxSortOrder.mockResolvedValue(null);
    await actions().createCafe(SEASON_ID, CAFE_INPUT);
    expect(store.insertCafe.mock.calls[0]![0].sort_order).toBe(0);
  });

  it("sanitizes text and tags before inserting (AC 2.3)", async () => {
    await actions().createCafe(SEASON_ID, {
      ...CAFE_INPUT,
      name: "<script>Bar</script>",
      tags: [" quiet ", "quiet", "<i>jazz</i>"],
    });
    expect(store.insertCafe.mock.calls[0]![0]).toMatchObject({
      name: "scriptBar/script",
      tags: ["quiet", "ijazz/i"],
    });
  });

  it("returns 400 latitude/longitude errors for NaN before database work (AC 2.2)", async () => {
    const result = await actions().createCafe(SEASON_ID, {
      ...CAFE_INPUT,
      latitude: Number.NaN,
      longitude: Number.NaN,
      tags: [],
    });
    expect(result).toEqual({
      status: 400,
      fieldErrors: {
        latitude: expect.stringMatching(/latitude/i),
        longitude: expect.stringMatching(/longitude/i),
        tags: expect.any(String),
      },
    });
    expectNoDatabaseWork();
  });

  it("returns 404 for an invalid season id without database work", async () => {
    expect(await actions().createCafe("season-1", CAFE_INPUT)).toMatchObject({
      status: 404,
    });
    expectNoDatabaseWork();
  });

  it("returns 404 when the season doesn't exist", async () => {
    store.getSeason.mockResolvedValue(null);
    expect(await actions().createCafe(SEASON_ID, CAFE_INPUT)).toMatchObject({
      status: 404,
    });
    expect(store.insertCafe).not.toHaveBeenCalled();
  });

  it("maps a foreign-key failure (season removed meanwhile) to 404", async () => {
    store.insertCafe.mockRejectedValue(dbError("23503"));
    expect(await actions().createCafe(SEASON_ID, CAFE_INPUT)).toMatchObject({
      status: 404,
    });
  });

  it("retries with a fresh stop number when a concurrent create took it (23505)", async () => {
    store.maxSortOrder.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    store.insertCafe
      .mockRejectedValueOnce(dbError("23505"))
      .mockResolvedValueOnce(CAFE);

    expect(await actions().createCafe(SEASON_ID, CAFE_INPUT)).toMatchObject({
      status: 201,
    });
    expect(
      store.insertCafe.mock.calls.map((call) => call[0].sort_order)
    ).toEqual([2, 3]);
  });

  it("gives up after 3 conflicting attempts with 500", async () => {
    store.insertCafe.mockRejectedValue(dbError("23505"));
    expect(await actions().createCafe(SEASON_ID, CAFE_INPUT)).toMatchObject({
      status: 500,
    });
    expect(store.insertCafe).toHaveBeenCalledTimes(3);
  });
});

describe("updateCafe (AC 2.3)", () => {
  it("updates a live café and returns 200", async () => {
    expect(await actions().updateCafe(CAFE_ID, CAFE_INPUT)).toEqual({
      status: 200,
      cafe: CAFE,
    });
    expect(store.updateLiveCafe).toHaveBeenCalledExactlyOnceWith(
      CAFE_ID,
      CAFE_INPUT
    );
  });

  it("returns 404 when the café doesn't exist", async () => {
    store.updateLiveCafe.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(null);
    expect(await actions().updateCafe(CAFE_ID, CAFE_INPUT)).toMatchObject({
      status: 404,
    });
  });

  it("refuses to edit a retired café (restore first)", async () => {
    store.updateLiveCafe.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(RETIRED);
    expect(await actions().updateCafe(CAFE_ID, CAFE_INPUT)).toEqual({
      status: 400,
      fieldErrors: {},
      formError: expect.stringMatching(/restore/i),
    });
  });

  it("returns 400 field errors and 404 for a bad id before database work", async () => {
    expect(
      await actions().updateCafe(CAFE_ID, { ...CAFE_INPUT, name: "" })
    ).toMatchObject({ status: 400, fieldErrors: { name: expect.any(String) } });
    expect(await actions().updateCafe("x", CAFE_INPUT)).toMatchObject({
      status: 404,
    });
    expectNoDatabaseWork();
  });
});

describe("softDeleteCafe / restoreCafe (AC 2.5, 2.7, ADR-3)", () => {
  it("Remove stamps deleted_at with the clock and returns 200", async () => {
    store.setDeletedAt.mockResolvedValue(RETIRED);
    expect(await actions().softDeleteCafe(CAFE_ID)).toEqual({
      status: 200,
      cafe: RETIRED,
    });
    expect(store.setDeletedAt).toHaveBeenCalledExactlyOnceWith(
      CAFE_ID,
      NOW.toISOString()
    );
  });

  it("Remove is idempotent: an already retired café keeps its timestamp", async () => {
    store.setDeletedAt.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(RETIRED);
    expect(await actions().softDeleteCafe(CAFE_ID)).toEqual({
      status: 200,
      cafe: RETIRED,
    });
  });

  it("Restore clears deleted_at and returns 200", async () => {
    expect(await actions().restoreCafe(CAFE_ID)).toEqual({
      status: 200,
      cafe: CAFE,
    });
    expect(store.setDeletedAt).toHaveBeenCalledExactlyOnceWith(CAFE_ID, null);
  });

  it("Restore is idempotent on a live café", async () => {
    store.setDeletedAt.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(CAFE);
    expect(await actions().restoreCafe(CAFE_ID)).toEqual({
      status: 200,
      cafe: CAFE,
    });
  });

  it.each(["softDeleteCafe", "restoreCafe"] as const)(
    "%s returns 404 for a missing café or an invalid id",
    async (name) => {
      store.setDeletedAt.mockResolvedValue(null);
      store.getCafe.mockResolvedValue(null);
      expect(await actions()[name](CAFE_ID)).toMatchObject({ status: 404 });
      expect(await actions()[name]("../cafes")).toMatchObject({
        status: 404,
      });
    }
  );

  it("a hard-delete attempt blocked by the trigger is never made", async () => {
    await actions().softDeleteCafe(CAFE_ID);
    expect(Object.keys(store)).not.toContain("deleteCafe");
  });
});

describe("logging (A09)", () => {
  it("logs only a step name and the error code, never ids or input", async () => {
    store.insertCafe.mockRejectedValue(dbError("XX000"));
    await actions().createCafe(SEASON_ID, CAFE_INPUT);

    const logged = JSON.stringify(deps.logError.mock.calls);
    expect(deps.logError).toHaveBeenCalledWith("createCafe.insert", "XX000");
    for (const secret of [
      SEASON_ID,
      ADMIN.userId,
      ADMIN.displayName,
      "Rosehip",
    ]) {
      expect(logged).not.toContain(secret);
    }
  });

  it("falls back to console.error with the same redacted arguments", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { logError: _drop, ...rest } = deps;
    void _drop;
    store.getSeason.mockRejectedValue(dbError("XX001"));
    await createOrganizerActions(rest).setActiveSeason(SEASON_ID);
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("setActiveSeason.read"),
      "XX001"
    );
    spy.mockRestore();
  });
});

describe("results stay truthful when RLS silently skips a write (security review I2)", () => {
  it("Remove answers 403 when nothing changed but the café is still live", async () => {
    store.setDeletedAt.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(CAFE);
    expect(await actions().softDeleteCafe(CAFE_ID)).toMatchObject({
      status: 403,
    });
  });

  it("Restore answers 403 when nothing changed but the café is still retired", async () => {
    store.setDeletedAt.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(RETIRED);
    expect(await actions().restoreCafe(CAFE_ID)).toMatchObject({
      status: 403,
    });
  });

  it("updateCafe answers 403 when a live café wasn't updated", async () => {
    store.updateLiveCafe.mockResolvedValue(null);
    store.getCafe.mockResolvedValue(CAFE);
    expect(await actions().updateCafe(CAFE_ID, CAFE_INPUT)).toMatchObject({
      status: 403,
    });
  });
});
