// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import {
  REVIEW_PAGE_SIZE,
  createSupabaseRaffleReader,
  createSupabaseRaffleWriter,
} from "@/app/admin/raffle/supabaseRaffleStore";

type Result = { data: unknown; error: unknown };

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const SEASON_COLUMNS =
  "id, name, status, min_checkins, winner_count, public_seed, raffle_drawn_at, pool_snapshot, winners";

const SEASON_ROW = {
  id: SEASON_ID,
  name: "Autumn Crawl",
  status: "ACTIVE",
  min_checkins: 3,
  winner_count: 2,
  public_seed: "AUTUMN-CRAWL-2026",
  raffle_drawn_at: null,
  pool_snapshot: null,
  winners: null,
};

const SEASON = {
  id: SEASON_ID,
  name: "Autumn Crawl",
  status: "ACTIVE",
  minCheckins: 3,
  winnerCount: 2,
  publicSeed: "AUTUMN-CRAWL-2026",
  raffleDrawnAt: null,
  poolSnapshot: [],
  winners: [],
};

/** PostgREST builder fake: each awaited chain yields the next queued result. */
function fakeClient(...results: Result[]) {
  const calls: unknown[][] = [];
  const queue = [...results];
  const next = () => queue.shift() ?? { data: null, error: null };
  const builder: Record<string, unknown> = {};
  for (const method of [
    "select",
    "update",
    "insert",
    "delete",
    "eq",
    "is",
    "in",
    "order",
    "range",
  ]) {
    builder[method] = (...args: unknown[]) => (
      calls.push([method, ...args]),
      builder
    );
  }
  builder.maybeSingle = async () => (calls.push(["maybeSingle"]), next());
  builder.then = (resolve: (r: Result) => unknown) => resolve(next());
  const from = vi.fn((table: string) => (calls.push(["from", table]), builder));
  return { client: { from } as never, calls };
}

const names = (calls: unknown[][]) => calls.map((c) => c[0]);

/** The configuration a draw was computed with (read before finalize). */
const DRAWN_WITH = {
  minCheckins: 2,
  winnerCount: 1,
  publicSeed: "AUTUMN-CRAWL-2026",
};

describe("createSupabaseRaffleReader", () => {
  it("reads the season row and maps it", async () => {
    const { client, calls } = fakeClient({ data: SEASON_ROW, error: null });
    expect(
      await createSupabaseRaffleReader(client).getSeason(SEASON_ID)
    ).toEqual(SEASON);
    expect(calls).toContainEqual(["from", "seasons"]);
    expect(calls).toContainEqual(["select", SEASON_COLUMNS]);
    expect(calls).toContainEqual(["eq", "id", SEASON_ID]);
  });

  it("maps drawn jsonb arrays and keeps only string ids", async () => {
    const { client } = fakeClient({
      data: {
        ...SEASON_ROW,
        raffle_drawn_at: "2026-12-10T00:00:00+00:00",
        pool_snapshot: ["a", "b"],
        winners: ["b"],
      },
      error: null,
    });
    const season =
      await createSupabaseRaffleReader(client).getSeason(SEASON_ID);
    expect(season).toMatchObject({
      raffleDrawnAt: "2026-12-10T00:00:00+00:00",
      poolSnapshot: ["a", "b"],
      winners: ["b"],
    });
  });

  it("returns null for a missing season and throws DatabaseError on error", async () => {
    const missing = fakeClient({ data: null, error: null });
    expect(
      await createSupabaseRaffleReader(missing.client).getSeason(SEASON_ID)
    ).toBeNull();
    const broken = fakeClient({
      data: null,
      error: { code: "42501", message: "no" },
    });
    await expect(
      createSupabaseRaffleReader(broken.client).getSeason(SEASON_ID)
    ).rejects.toEqual(new DatabaseError("42501", "no"));
  });

  it("pages through every review in the season", async () => {
    const page = (n: number, from: number) =>
      Array.from({ length: n }, (_, i) => ({
        user_id: `u${from + i}`,
        cafe_id: "c",
      }));
    const { client, calls } = fakeClient(
      { data: page(REVIEW_PAGE_SIZE, 0), error: null },
      { data: page(2, REVIEW_PAGE_SIZE), error: null }
    );
    const rows =
      await createSupabaseRaffleReader(client).listSeasonReviews(SEASON_ID);
    expect(rows).toHaveLength(REVIEW_PAGE_SIZE + 2);
    expect(rows[0]).toEqual({ userId: "u0", cafeId: "c" });
    expect(calls).toContainEqual(["eq", "season_id", SEASON_ID]);
    expect(calls).toContainEqual(["range", 0, REVIEW_PAGE_SIZE - 1]);
    expect(calls).toContainEqual([
      "range",
      REVIEW_PAGE_SIZE,
      2 * REVIEW_PAGE_SIZE - 1,
    ]);
    // A stable order so pages never skip or repeat rows.
    expect(calls).toContainEqual(["order", "id", { ascending: true }]);
  });

  it("reads display names for the given ids only, skipping the query for none", async () => {
    const { client, calls } = fakeClient({
      data: [{ id: "u1", display_name: "Ada" }],
      error: null,
    });
    const reader = createSupabaseRaffleReader(client);
    expect(await reader.listDisplayNames(["u1"])).toEqual(
      new Map([["u1", "Ada"]])
    );
    expect(calls).toContainEqual(["in", "id", ["u1"]]);
    const empty = fakeClient();
    expect(
      await createSupabaseRaffleReader(empty.client).listDisplayNames([])
    ).toEqual(new Map());
    expect(empty.client).toBeDefined();
    expect(names(empty.calls)).not.toContain("from");
  });
});

describe("createSupabaseRaffleWriter", () => {
  const CONFIG = { minCheckins: 4, winnerCount: 1, publicSeed: "S" };

  it("saves the three inputs with the user-scoped client", async () => {
    const user = fakeClient({ data: SEASON_ROW, error: null });
    const service = vi.fn();
    const writer = createSupabaseRaffleWriter(user.client, service);
    expect(await writer.saveConfig(SEASON_ID, CONFIG)).toEqual(SEASON);
    expect(user.calls).toContainEqual([
      "update",
      { min_checkins: 4, winner_count: 1, public_seed: "S" },
    ]);
    expect(service).not.toHaveBeenCalled();
  });

  it("finalizes with the service client only where raffle_drawn_at is null", async () => {
    const user = fakeClient();
    const service = fakeClient({ data: [{ id: SEASON_ID }], error: null });
    const writer = createSupabaseRaffleWriter(
      user.client,
      () => service.client
    );
    const ok = await writer.finalize(
      SEASON_ID,
      {
        poolSnapshot: ["a", "b"],
        winners: ["b"],
        drawnAt: "2026-12-11T12:00:00.000Z",
      },
      DRAWN_WITH
    );
    expect(ok).toBe(true);
    expect(service.calls).toContainEqual([
      "update",
      {
        pool_snapshot: ["a", "b"],
        winners: ["b"],
        raffle_drawn_at: "2026-12-11T12:00:00.000Z",
      },
    ]);
    expect(service.calls).toContainEqual(["eq", "id", SEASON_ID]);
    expect(service.calls).toContainEqual(["is", "raffle_drawn_at", null]);
    // Optimistic concurrency: only the configuration the draw used.
    expect(service.calls).toContainEqual(["eq", "min_checkins", 2]);
    expect(service.calls).toContainEqual(["eq", "winner_count", 1]);
    expect(service.calls).toContainEqual([
      "eq",
      "public_seed",
      "AUTUMN-CRAWL-2026",
    ]);
    expect(names(service.calls)).not.toContain("delete");
    expect(names(user.calls)).not.toContain("update");
  });

  it("reports false when no row was updated (a concurrent run or config change)", async () => {
    const service = fakeClient({ data: [], error: null });
    const writer = createSupabaseRaffleWriter(
      fakeClient().client,
      () => service.client
    );
    expect(
      await writer.finalize(
        SEASON_ID,
        {
          poolSnapshot: [],
          winners: [],
          drawnAt: "2026-12-11T12:00:00.000Z",
        },
        DRAWN_WITH
      )
    ).toBe(false);
  });

  it("throws DatabaseError with the PT409 code from the lock trigger", async () => {
    const service = fakeClient({
      data: null,
      error: { code: "PT409", message: "locked" },
    });
    const writer = createSupabaseRaffleWriter(
      fakeClient().client,
      () => service.client
    );
    await expect(
      writer.finalize(
        SEASON_ID,
        {
          poolSnapshot: [],
          winners: [],
          drawnAt: "2026-12-11T12:00:00.000Z",
        },
        DRAWN_WITH
      )
    ).rejects.toEqual(new DatabaseError("PT409", "locked"));
  });
});
