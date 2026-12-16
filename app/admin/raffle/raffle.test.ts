import { describe, expect, it } from "vitest";
import {
  buildParticipants,
  drawNotice,
  eligiblePool,
  statusLabel,
  ticketCode,
  ticketsFor,
  type ReviewRow,
} from "@/app/admin/raffle/raffle";
import { normalizePool } from "@/lib/raffleEngine";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const C = "cccccccc-0000-4000-8000-000000000003";
const CAFE = (n: number) => `cafe-${n}`;

const NAMES = new Map([
  [A, "Ada"],
  [B, "Bo"],
  [C, "Cy"],
]);

function reviews(...pairs: Array<[string, number]>): ReviewRow[] {
  return pairs.map(([userId, cafe]) => ({ userId, cafeId: CAFE(cafe) }));
}

describe("eligiblePool (AC 3.1, AC 3.4)", () => {
  it("counts unique cafés, so repeat reviews of one café count once", () => {
    const rows = reviews([A, 1], [A, 1], [A, 1], [B, 1], [B, 2]);
    expect(eligiblePool(rows, 2)).toEqual([B]);
  });

  it("includes users exactly at min_checkins", () => {
    expect(eligiblePool(reviews([A, 1], [A, 2]), 2)).toEqual([A]);
  });

  it("returns ids in normalizePool order regardless of input order", () => {
    const rows = reviews([C, 1], [A, 1], [B, 1]);
    expect(eligiblePool(rows, 1)).toEqual(normalizePool([C, A, B]));
  });

  it("is empty with no reviews", () => {
    expect(eligiblePool([], 1)).toEqual([]);
  });
});

describe("buildParticipants (AC 3.1)", () => {
  const season = { name: "Autumn Crawl", minCheckins: 3 };

  it("reports total reviews, unique cafés and repeat visits", () => {
    const rows = reviews([A, 1], [A, 1], [A, 2], [A, 3]);
    const [ada] = buildParticipants(rows, NAMES, season, []);
    expect(ada).toMatchObject({
      userId: A,
      name: "Ada",
      totalReviews: 4,
      uniqueCafes: 3,
      repeatVisits: 1,
      status: { kind: "eligible" },
    });
  });

  it("marks users below the bar as N short", () => {
    const [bo] = buildParticipants(reviews([B, 1]), NAMES, season, []);
    expect(bo.status).toEqual({ kind: "short", short: 2 });
  });

  it("marks published winners with their ticket, in draw order first", () => {
    const rows = reviews([A, 1], [A, 2], [A, 3], [B, 1], [B, 2], [B, 3]);
    const list = buildParticipants(rows, NAMES, season, [B, A]);
    expect(list.map((p) => p.userId)).toEqual([B, A]);
    expect(list[0].status).toEqual({
      kind: "winner",
      ticket: "BR-AUTUMN-CRAWL-001",
    });
    expect(list[1].status).toEqual({
      kind: "winner",
      ticket: "BR-AUTUMN-CRAWL-002",
    });
  });

  it("orders eligible before short, then by unique cafés and name", () => {
    const rows = reviews([C, 1], [B, 1], [B, 2], [A, 1], [A, 2], [A, 3]);
    const list = buildParticipants(rows, NAMES, season, []);
    expect(list.map((p) => p.userId)).toEqual([A, B, C]);
  });

  it("falls back to a neutral name when the users row has none", () => {
    const [p] = buildParticipants(reviews([A, 1]), new Map(), season, []);
    expect(p.name).toBe("Unnamed explorer");
  });
});

describe("ticketCode (AC 3.5)", () => {
  it("formats BR-<SEASON>-00N from the season name", () => {
    expect(ticketCode("Autumn Crawl", 1)).toBe("BR-AUTUMN-CRAWL-001");
    expect(ticketCode("Autumn Crawl", 12)).toBe("BR-AUTUMN-CRAWL-012");
  });

  it("folds accents, collapses punctuation and caps the slug at 16", () => {
    expect(ticketCode("Café  crème — été!", 3)).toBe("BR-CAFE-CREME-ETE-003");
    expect(ticketCode("Spring Blossom Morning Crawl", 1)).toBe(
      "BR-SPRING-BLOSSOM-M-001"
    );
  });

  it("uses SEASON when the name has no letters or digits", () => {
    expect(ticketCode("★★★", 2)).toBe("BR-SEASON-002");
  });
});

describe("ticketsFor", () => {
  it("numbers winners in draw order with their names", () => {
    expect(ticketsFor("Fall", [C, A], NAMES)).toEqual([
      { code: "BR-FALL-001", userId: C, name: "Cy" },
      { code: "BR-FALL-002", userId: A, name: "Ada" },
    ]);
  });
});

describe("drawNotice (AC 3.7)", () => {
  it("says no tickets are issued for an empty pool", () => {
    expect(drawNotice(0, 3)).toMatch(/no eligible participants/i);
    expect(drawNotice(0, 3)).toMatch(/no tickets/i);
  });

  it("says everyone eligible wins when the pool is short", () => {
    const notice = drawNotice(2, 3);
    expect(notice).toMatch(/all 2 eligible participants win/i);
  });

  it("uses the singular for one eligible participant", () => {
    expect(drawNotice(1, 3)).toMatch(/the only eligible participant wins/i);
  });

  it("is null when the pool covers every prize", () => {
    expect(drawNotice(3, 3)).toBeNull();
    expect(drawNotice(9, 3)).toBeNull();
  });
});

describe("statusLabel (AC 3.1)", () => {
  it("renders Winner, Eligible and N short", () => {
    expect(statusLabel({ kind: "winner", ticket: "BR-X-001" })).toBe("Winner");
    expect(statusLabel({ kind: "eligible" })).toBe("Eligible");
    expect(statusLabel({ kind: "short", short: 2 })).toBe("2 short");
  });
});
