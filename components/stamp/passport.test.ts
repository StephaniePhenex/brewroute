import { describe, expect, it } from "vitest";
import { buildPassport } from "@/components/stamp/passport";
import { MOCK_EXPLORER, MOCK_SEASON } from "@/lib/mocks/explore";
import { MOCK_STAMP_DATA } from "@/lib/mocks/stamp";
import type { Review } from "@/lib/types/explore";

const { cafes, reviews } = MOCK_STAMP_DATA;

const LIVE_IDS = [
  "cafe-paper-lantern",
  "cafe-rosehip",
  "cafe-fern-filter",
  "cafe-ochre-hour",
  "cafe-little-atlas",
  "cafe-gilded-kettle",
];

const stampOf = (passport: ReturnType<typeof buildPassport>, cafeId: string) =>
  passport.stamps.find((s) => s.cafe.id === cafeId)!;

describe("buildPassport (Issue #8)", () => {
  it("has one stamp per live café of the ACTIVE season, in stop order", () => {
    const passport = buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER);

    // Marigold is retired; Tidepool belongs to the archived summer season.
    expect(passport.stamps.map((s) => s.cafe.id)).toEqual(LIVE_IDS);
    expect(passport.stamps.map((s) => s.stop)).toEqual([
      "01",
      "02",
      "03",
      "04",
      "05",
      "06",
    ]);
    expect(passport.stamps.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("marks earned stamps and leaves the rest unstamped", () => {
    const passport = buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER);

    expect(
      passport.stamps.filter((s) => s.stamped).map((s) => s.cafe.id)
    ).toEqual(["cafe-paper-lantern", "cafe-fern-filter"]);
    expect(passport.stampedCount).toBe(2);
    expect(passport.counter).toBe("2/6 STAMPS");
  });

  it("keeps the explorer's latest tasting note, own rating and first stamp date", () => {
    const passport = buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER);
    const lantern = stampOf(passport, "cafe-paper-lantern");

    // Two visits: r-02 (Oct 19) is newer than r-01 (Oct 4).
    expect(lantern.latestNote).toMatch(/^Second visit for the Kenyan/);
    // Mean of (5+5+4)/3 and (4+5+5)/3 = 4.666… → 4.7.
    expect(lantern.ownRating).toBe(4.7);
    expect(lantern.stampedAt).toBe("2026-10-04T17:12:00Z");
  });

  it("shows the community rating on every stamp, null when unrated (never NaN)", () => {
    const passport = buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER);

    // Rosehip: Mika (4,5,2) and Jules (3,4,3) → (3.667 + 3.333) / 2 = 3.5.
    expect(stampOf(passport, "cafe-rosehip").rating).toBe(3.5);
    expect(stampOf(passport, "cafe-gilded-kettle").rating).toBeNull();
  });

  it("gives unstamped cafés no own note, rating or date", () => {
    const rosehip = stampOf(
      buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER),
      "cafe-rosehip"
    );
    expect(rosehip).toMatchObject({
      stamped: false,
      latestNote: null,
      ownRating: null,
      stampedAt: null,
    });
  });

  it("counts retired cafés toward the raffle (AC 3.1) but not the stamp counter", () => {
    const passport = buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER);

    // Paper Lantern, Fern & Filter, and the retired Marigold.
    expect(passport.progress).toEqual({
      value: 3,
      max: 3,
      percent: 100,
      complete: true,
    });
    expect(passport.status).toBe("Raffle entry unlocked");
  });

  it("ignores the explorer's reviews from other seasons", () => {
    // Wren's only summer review is at Tidepool; it must not stamp anything.
    const autumnOnly = reviews.filter((r) => r.seasonId === MOCK_SEASON.id);
    expect(buildPassport(MOCK_SEASON, cafes, reviews, MOCK_EXPLORER)).toEqual(
      buildPassport(MOCK_SEASON, cafes, autumnOnly, MOCK_EXPLORER)
    );
  });

  it("recomputes stamps and eligibility once a review is gone (AC 6.3)", () => {
    const remaining: Review[] = reviews.filter((r) => r.id !== "r-03");
    const passport = buildPassport(
      MOCK_SEASON,
      cafes,
      remaining,
      MOCK_EXPLORER
    );

    expect(stampOf(passport, "cafe-fern-filter").stamped).toBe(false);
    expect(passport.counter).toBe("1/6 STAMPS");
    expect(passport.progress.value).toBe(2);
    expect(passport.status).toBe("Visit 1 more café to enter the draw");
  });

  it("keeps a stamp while another review of the same café remains (AC 5.5)", () => {
    const remaining = reviews.filter((r) => r.id !== "r-02");
    const lantern = stampOf(
      buildPassport(MOCK_SEASON, cafes, remaining, MOCK_EXPLORER),
      "cafe-paper-lantern"
    );
    expect(lantern.stamped).toBe(true);
    expect(lantern.latestNote).toMatch(/^Ethiopian Guji/);
  });

  it("shows a signed-out passport: nothing stamped, counting from zero", () => {
    const passport = buildPassport(MOCK_SEASON, cafes, reviews, null);

    expect(passport.stamps.every((s) => !s.stamped)).toBe(true);
    expect(passport.stamps.every((s) => s.latestNote === null)).toBe(true);
    expect(passport.counter).toBe("SIGNED OUT");
    expect(passport.progress.value).toBe(0);
    expect(passport.status).toBe("Visit 3 more cafés to enter the draw");
  });

  it("announces a win once the season's raffle is drawn (AC 5.6)", () => {
    const drawn = {
      ...MOCK_SEASON,
      raffleDrawnAt: "2026-12-01T19:00:00Z",
      winners: [MOCK_EXPLORER.userId],
    };
    expect(buildPassport(drawn, cafes, reviews, MOCK_EXPLORER).status).toBe(
      "You won this season's raffle"
    );
  });
});
