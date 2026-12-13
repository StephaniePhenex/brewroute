import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  RAFFLE_MESSAGES,
  createRaffleActions,
  type RaffleDeps,
  type RaffleReader,
  type RaffleWriter,
} from "@/app/admin/raffle/raffleActions";
import type { RaffleConfigInput } from "@/app/admin/raffle/config";
import type { RaffleSeason, ReviewRow } from "@/app/admin/raffle/raffle";
import { drawWinners } from "@/lib/raffleEngine";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { ExplorerSession } from "@/lib/types/explore";

const SEASON_ID = "11111111-1111-4111-8111-111111111111";
const U = (n: number) => `0000000${n}-0000-4000-8000-00000000000${n}`;
const NOW = new Date("2026-12-11T12:00:00.000Z");

const ADMIN: ExplorerSession = {
  userId: U(9),
  displayName: "Org",
  role: "ADMIN",
};
const USER: ExplorerSession = { ...ADMIN, role: "USER" };

function season(over: Partial<RaffleSeason> = {}): RaffleSeason {
  return {
    id: SEASON_ID,
    name: "Autumn Crawl",
    status: "ACTIVE",
    minCheckins: 2,
    winnerCount: 2,
    publicSeed: "AUTUMN-CRAWL-2026",
    raffleDrawnAt: null,
    poolSnapshot: [],
    winners: [],
    ...over,
  };
}

// U(1), U(2), U(3) reach 2 unique cafés; U(4) has one café twice (1 short).
const REVIEWS: ReviewRow[] = [
  { userId: U(1), cafeId: "c1" },
  { userId: U(1), cafeId: "c2" },
  { userId: U(2), cafeId: "c1" },
  { userId: U(2), cafeId: "c3" },
  { userId: U(3), cafeId: "c2" },
  { userId: U(3), cafeId: "c3" },
  { userId: U(4), cafeId: "c1" },
  { userId: U(4), cafeId: "c1" },
];
const POOL = [U(1), U(2), U(3)];

interface Harness {
  deps: RaffleDeps;
  reader: { [K in keyof RaffleReader]: ReturnType<typeof vi.fn> };
  writer: { [K in keyof RaffleWriter]: ReturnType<typeof vi.fn> };
  getReader: ReturnType<typeof vi.fn>;
  getWriter: ReturnType<typeof vi.fn>;
  logError: ReturnType<typeof vi.fn>;
  logRun: ReturnType<typeof vi.fn>;
}

function harness(
  opts: {
    signedIn?: boolean;
    session?: ExplorerSession | null;
    season?: RaffleSeason | null;
  } = {}
): Harness {
  const current = opts.season === undefined ? season() : opts.season;
  const reader = {
    getSeason: vi.fn().mockResolvedValue(current),
    listSeasonReviews: vi.fn().mockResolvedValue(REVIEWS),
    listDisplayNames: vi
      .fn()
      .mockResolvedValue(new Map(POOL.map((id, i) => [id, `User ${i + 1}`]))),
  };
  const writer = {
    saveConfig: vi.fn(),
    finalize: vi.fn().mockResolvedValue(true),
  };
  const getReader = vi.fn(() => reader);
  const getWriter = vi.fn(() => writer);
  const logError = vi.fn();
  const logRun = vi.fn();
  const deps: RaffleDeps = {
    isSignedIn: vi.fn().mockResolvedValue(opts.signedIn ?? true),
    getSession: vi
      .fn()
      .mockResolvedValue(opts.session === undefined ? ADMIN : opts.session),
    getReader,
    getWriter,
    now: () => NOW,
    logError,
    logRun,
  };
  return { deps, reader, writer, getReader, getWriter, logError, logRun };
}

type ActionName =
  | "getDashboard"
  | "previewRaffle"
  | "runRaffle"
  | "verifyRaffle"
  | "updateRaffleConfig";
const CONFIG = { minCheckins: 3, winnerCount: 1, publicSeed: "NEW-SEED" };
const call = (h: Harness, name: ActionName, id = SEASON_ID) => {
  const actions = createRaffleActions(h.deps);
  return name === "updateRaffleConfig"
    ? actions.updateRaffleConfig(id, CONFIG)
    : actions[name](id);
};
const ALL: ActionName[] = [
  "getDashboard",
  "previewRaffle",
  "runRaffle",
  "verifyRaffle",
  "updateRaffleConfig",
];

describe("access control (AC 1.1)", () => {
  it.each(ALL)("%s: signed out → 403 with no database work", async (name) => {
    const h = harness({ signedIn: false });
    expect(await call(h, name)).toEqual({
      status: 403,
      formError: RAFFLE_MESSAGES.forbidden,
    });
    expect(h.deps.getSession).not.toHaveBeenCalled();
    expect(h.getReader).not.toHaveBeenCalled();
    expect(h.getWriter).not.toHaveBeenCalled();
  });

  it.each(ALL)("%s: USER role → 403, nothing read or written", async (name) => {
    const h = harness({ session: USER });
    expect((await call(h, name)).status).toBe(403);
    expect(h.getReader).not.toHaveBeenCalled();
    expect(h.getWriter).not.toHaveBeenCalled();
    expect(h.logError).toHaveBeenCalledWith(
      expect.stringContaining("authorize"),
      "forbidden"
    );
  });

  it.each(ALL)("%s: no users row → 403", async (name) => {
    expect((await call(harness({ session: null }), name)).status).toBe(403);
  });

  it.each(ALL)(
    "%s: a non-GUID season id → 404 before any query",
    async (name) => {
      const h = harness();
      expect((await call(h, name, "not-a-guid")).status).toBe(404);
      expect(h.deps.getSession).not.toHaveBeenCalled();
    }
  );

  it.each(ALL)("%s: unknown season → 404", async (name) => {
    expect((await call(harness({ season: null }), name)).status).toBe(404);
  });
});

describe("getDashboard (AC 3.1)", () => {
  it("lists participants with totals, repeats and status", async () => {
    const result = await createRaffleActions(harness().deps).getDashboard(
      SEASON_ID
    );
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    const short = result.dashboard.participants.find((p) => p.userId === U(4));
    expect(short).toMatchObject({
      totalReviews: 2,
      uniqueCafes: 1,
      repeatVisits: 1,
      status: { kind: "short", short: 1 },
    });
    expect(result.dashboard.published).toBeNull();
  });

  it("shows the published tickets once drawn", async () => {
    const drawn = season({
      raffleDrawnAt: "2026-12-10T00:00:00.000Z",
      poolSnapshot: POOL,
      winners: [U(2), U(1)],
    });
    const result = await createRaffleActions(
      harness({ season: drawn }).deps
    ).getDashboard(SEASON_ID);
    if (result.status !== 200) throw new Error("expected 200");
    expect(result.dashboard.published?.tickets.map((t) => t.code)).toEqual([
      "BR-AUTUMN-CRAWL-001",
      "BR-AUTUMN-CRAWL-002",
    ]);
    expect(result.dashboard.published?.poolSize).toBe(3);
  });
});

describe("previewRaffle (AC 3.3)", () => {
  it("returns drawWinners over the eligible pool and writes nothing", async () => {
    const h = harness();
    const result = await createRaffleActions(h.deps).previewRaffle(SEASON_ID);
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.draw.tickets.map((t) => t.userId)).toEqual(
      drawWinners(POOL, "AUTUMN-CRAWL-2026", 2)
    );
    expect(result.draw.poolSize).toBe(3);
    expect(h.getWriter).not.toHaveBeenCalled();
  });

  it("is identical for identical inputs", async () => {
    const actions = createRaffleActions(harness().deps);
    expect(await actions.previewRaffle(SEASON_ID)).toEqual(
      await actions.previewRaffle(SEASON_ID)
    );
  });

  it("issues no tickets for an empty pool (AC 3.7)", async () => {
    const h = harness();
    h.reader.listSeasonReviews.mockResolvedValue([]);
    const result = await createRaffleActions(h.deps).previewRaffle(SEASON_ID);
    if (result.status !== 200) throw new Error("expected 200");
    expect(result.draw.tickets).toEqual([]);
    expect(result.draw.notice).toMatch(/no tickets/i);
  });

  it("gives everyone a ticket when the pool is short (AC 3.7)", async () => {
    const h = harness({ season: season({ winnerCount: 5 }) });
    const result = await createRaffleActions(h.deps).previewRaffle(SEASON_ID);
    if (result.status !== 200) throw new Error("expected 200");
    expect(result.draw.tickets).toHaveLength(3);
    expect(result.draw.notice).toMatch(/all 3 eligible participants win/i);
  });
});

describe("runRaffle (AC 3.5, 3.6)", () => {
  it("persists pool, winners and drawn-at once, then returns 200", async () => {
    const h = harness();
    const drawn = season({
      raffleDrawnAt: NOW.toISOString(),
      poolSnapshot: POOL,
      winners: drawWinners(POOL, "AUTUMN-CRAWL-2026", 2),
    });
    h.reader.getSeason
      .mockResolvedValueOnce(season())
      .mockResolvedValueOnce(drawn);
    const result = await createRaffleActions(h.deps).runRaffle(SEASON_ID);

    expect(h.writer.finalize).toHaveBeenCalledTimes(1);
    expect(h.writer.finalize).toHaveBeenCalledWith(
      SEASON_ID,
      {
        poolSnapshot: POOL,
        winners: drawWinners(POOL, "AUTUMN-CRAWL-2026", 2),
        drawnAt: NOW.toISOString(),
      },
      // Optimistic concurrency: finalize only matches the config drawn with.
      { minCheckins: 2, winnerCount: 2, publicSeed: "AUTUMN-CRAWL-2026" }
    );
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.dashboard.published?.tickets[0].code).toBe(
      "BR-AUTUMN-CRAWL-001"
    );
    expect(h.logRun).toHaveBeenCalledWith(expect.stringContaining("drawn"));
    // A09: the run log carries no ids or names.
    for (const [event] of h.logRun.mock.calls) {
      expect(event).not.toContain(SEASON_ID);
      expect(event).not.toContain(U(1));
    }
  });

  it("returns 409 and writes nothing when already drawn", async () => {
    const h = harness({
      season: season({ raffleDrawnAt: "2026-12-10T00:00:00.000Z" }),
    });
    expect(await createRaffleActions(h.deps).runRaffle(SEASON_ID)).toEqual({
      status: 409,
      formError: RAFFLE_MESSAGES.alreadyDrawn,
    });
    expect(h.getWriter).not.toHaveBeenCalled();
  });

  it("returns 409 when a concurrent run finalized first (0 rows)", async () => {
    const h = harness();
    h.writer.finalize.mockResolvedValue(false);
    h.reader.getSeason
      .mockResolvedValueOnce(season())
      .mockResolvedValueOnce(
        season({ raffleDrawnAt: "2026-12-11T11:59:59.000Z" })
      );
    expect(await createRaffleActions(h.deps).runRaffle(SEASON_ID)).toEqual({
      status: 409,
      formError: RAFFLE_MESSAGES.alreadyDrawn,
    });
  });

  it("returns 409 when the config changed between read and finalize (0 rows)", async () => {
    const h = harness();
    h.writer.finalize.mockResolvedValue(false);
    h.reader.getSeason
      .mockResolvedValueOnce(season())
      .mockResolvedValueOnce(season({ publicSeed: "CHANGED-SEED" }));
    expect(await createRaffleActions(h.deps).runRaffle(SEASON_ID)).toEqual({
      status: 409,
      formError: RAFFLE_MESSAGES.configChanged,
    });
    expect(h.logRun).not.toHaveBeenCalled();
  });

  it("returns 404 when the season vanished before the 0-row recheck", async () => {
    const h = harness();
    h.writer.finalize.mockResolvedValue(false);
    h.reader.getSeason
      .mockResolvedValueOnce(season())
      .mockResolvedValueOnce(null);
    expect(
      (await createRaffleActions(h.deps).runRaffle(SEASON_ID)).status
    ).toBe(404);
  });

  it("publishes no draw when the seed changes mid-run (in-memory row)", async () => {
    // A tiny stand-in for the seasons row that applies finalize's predicate
    // like the conditional UPDATE does.
    let row = season();
    const h = harness();
    h.reader.getSeason.mockImplementation(async () => ({ ...row }));
    h.reader.listSeasonReviews.mockImplementation(async () => {
      // Another organizer saves a new seed after the season was read.
      row = { ...row, publicSeed: "CHANGED-SEED" };
      return REVIEWS;
    });
    h.writer.finalize.mockImplementation(
      async (
        _id: string,
        result: { poolSnapshot: string[]; winners: string[]; drawnAt: string },
        drawnWith: RaffleConfigInput
      ) => {
        const matches =
          row.raffleDrawnAt === null &&
          row.minCheckins === drawnWith.minCheckins &&
          row.winnerCount === drawnWith.winnerCount &&
          row.publicSeed === drawnWith.publicSeed;
        if (!matches) return false;
        row = {
          ...row,
          poolSnapshot: result.poolSnapshot,
          winners: result.winners,
          raffleDrawnAt: result.drawnAt,
        };
        return true;
      }
    );

    const result = await createRaffleActions(h.deps).runRaffle(SEASON_ID);
    expect(result).toEqual({
      status: 409,
      formError: RAFFLE_MESSAGES.configChanged,
    });
    // Nothing was published under the new seed with winners from the old one.
    expect(row.raffleDrawnAt).toBeNull();
    expect(row.winners).toEqual([]);
  });

  it("maps the PT409 raffle lock to 409", async () => {
    const h = harness();
    h.writer.finalize.mockRejectedValue(new DatabaseError("PT409", "locked"));
    expect(
      (await createRaffleActions(h.deps).runRaffle(SEASON_ID)).status
    ).toBe(409);
  });

  it("maps other database errors to 500 and logs only step and code", async () => {
    const h = harness();
    h.writer.finalize.mockRejectedValue(new DatabaseError("XX000", "boom"));
    const result = await createRaffleActions(h.deps).runRaffle(SEASON_ID);
    expect(result).toEqual({ status: 500, formError: RAFFLE_MESSAGES.failed });
    expect(h.logError).toHaveBeenCalledWith("runRaffle.finalize", "XX000");
  });

  it("finalizes an empty pool with no winners (AC 3.7)", async () => {
    const h = harness();
    h.reader.listSeasonReviews.mockResolvedValue([]);
    await createRaffleActions(h.deps).runRaffle(SEASON_ID);
    expect(h.writer.finalize).toHaveBeenCalledWith(
      SEASON_ID,
      { poolSnapshot: [], winners: [], drawnAt: NOW.toISOString() },
      { minCheckins: 2, winnerCount: 2, publicSeed: "AUTUMN-CRAWL-2026" }
    );
  });
});

describe("verifyRaffle (AC 3.8)", () => {
  const winners = drawWinners(POOL, "AUTUMN-CRAWL-2026", 2);
  const drawn = (over: Partial<RaffleSeason> = {}) =>
    season({
      raffleDrawnAt: "2026-12-10T00:00:00.000Z",
      poolSnapshot: POOL,
      winners,
      ...over,
    });

  it("reports ✓ when the replay matches the published winners", async () => {
    const result = await createRaffleActions(
      harness({ season: drawn() }).deps
    ).verifyRaffle(SEASON_ID);
    expect(result).toMatchObject({ status: 200, drawn: true, verified: true });
  });

  it("reports ✗ when the published winners were altered", async () => {
    const result = await createRaffleActions(
      harness({ season: drawn({ winners: [...winners].reverse() }) }).deps
    ).verifyRaffle(SEASON_ID);
    expect(result).toMatchObject({ status: 200, drawn: true, verified: false });
  });

  it("replays from the snapshot, not today's reviews", async () => {
    const h = harness({ season: drawn() });
    h.reader.listSeasonReviews.mockResolvedValue([]);
    const result = await createRaffleActions(h.deps).verifyRaffle(SEASON_ID);
    expect(result).toMatchObject({ verified: true });
    expect(h.reader.listSeasonReviews).not.toHaveBeenCalled();
  });

  it("says not drawn yet before a run", async () => {
    expect(
      await createRaffleActions(harness().deps).verifyRaffle(SEASON_ID)
    ).toEqual({ status: 200, drawn: false });
  });
});

describe("updateRaffleConfig (AC 3.2)", () => {
  it("saves while undrawn and returns 200", async () => {
    const h = harness();
    const saved = season({ ...CONFIG });
    h.writer.saveConfig.mockResolvedValue(saved);
    expect(
      await createRaffleActions(h.deps).updateRaffleConfig(SEASON_ID, CONFIG)
    ).toEqual({ status: 200, season: saved });
    expect(h.writer.saveConfig).toHaveBeenCalledWith(SEASON_ID, CONFIG);
  });

  it("returns 400 with field errors before any query", async () => {
    const h = harness();
    const result = await createRaffleActions(h.deps).updateRaffleConfig(
      SEASON_ID,
      { ...CONFIG, winnerCount: 0 }
    );
    expect(result.status).toBe(400);
    expect(h.deps.getSession).not.toHaveBeenCalled();
  });

  it("returns 409 once drawn, without writing", async () => {
    const h = harness({
      season: season({ raffleDrawnAt: "2026-12-10T00:00:00.000Z" }),
    });
    expect(
      (await createRaffleActions(h.deps).updateRaffleConfig(SEASON_ID, CONFIG))
        .status
    ).toBe(409);
    expect(h.writer.saveConfig).not.toHaveBeenCalled();
  });

  it("maps a PT409 from the lock trigger (drawn meanwhile) to 409", async () => {
    const h = harness();
    h.writer.saveConfig.mockRejectedValue(new DatabaseError("PT409", "locked"));
    expect(
      (await createRaffleActions(h.deps).updateRaffleConfig(SEASON_ID, CONFIG))
        .status
    ).toBe(409);
  });

  it("maps RLS denial (42501) to 403 and a missing row to 404", async () => {
    const h = harness();
    h.writer.saveConfig.mockRejectedValueOnce(new DatabaseError("42501", "x"));
    expect(
      (await createRaffleActions(h.deps).updateRaffleConfig(SEASON_ID, CONFIG))
        .status
    ).toBe(403);
    h.writer.saveConfig.mockResolvedValueOnce(null);
    expect(
      (await createRaffleActions(h.deps).updateRaffleConfig(SEASON_ID, CONFIG))
        .status
    ).toBe(404);
  });
});

beforeEach(() => {
  vi.restoreAllMocks();
});
