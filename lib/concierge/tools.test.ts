// @vitest-environment node
import { describe, expect, it } from "vitest";
import { routeMinutes } from "./geo";
import { CAFES, fakeSource, REVIEWS, SEASON } from "./testFixtures";
import {
  calculateRouteOrder,
  extractKeywords,
  getSeasonalCafes,
  MAX_KEYWORDS,
  searchCafeReviews,
  withReviewCache,
  type RouteCafe,
} from "./tools";

const DEFAULT_TERMS = ["Quiet / Reading", "Fruity / floral"];

describe("AC 7.2 step 1 — getSeasonalCafes(seasonId, tags)", () => {
  it("returns the season's live cafés that match any requested tag, in stop order", async () => {
    const { source } = fakeSource();
    const result = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: DEFAULT_TERMS,
    });
    expect(result.fallback).toBe(false);
    expect(result.cafes.map((c) => c.id)).toEqual([
      "cafe-a",
      "cafe-c",
      "cafe-d",
    ]);
    expect(source.listLiveCafes).toHaveBeenCalledWith(SEASON);
  });

  it("returns coordinates, tags and the average rating for each café", async () => {
    const { source } = fakeSource();
    const { cafes } = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: DEFAULT_TERMS,
    });
    expect(cafes[0]).toEqual({
      id: "cafe-a",
      name: "Paper Lantern",
      latitude: 49.2827,
      longitude: -123.1207,
      tags: ["Quiet / Reading", "Fruity / floral"],
      avgRating: 4.5,
    });
    expect(cafes.map((c) => c.avgRating)).toEqual([4.5, 4.3, 4]);
  });

  it("lets a free-text keyword match a tag word, ignoring case (AC 7.1)", async () => {
    const { source } = fakeSource();
    const { cafes, fallback } = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: ["JAZZ"],
    });
    expect(fallback).toBe(false);
    expect(cafes.map((c) => c.id)).toEqual(["cafe-b"]);
  });

  it("falls back to every live café in the season when no tag matches", async () => {
    const { source } = fakeSource();
    const { cafes, fallback } = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: ["Espresso tonic"],
    });
    expect(fallback).toBe(true);
    expect(cafes.map((c) => c.id)).toEqual([
      "cafe-a",
      "cafe-b",
      "cafe-c",
      "cafe-d",
      "cafe-e",
    ]);
    expect(cafes.find((c) => c.id === "cafe-e")?.avgRating).toBeNull();
  });

  it("falls back to every live café when no tags are requested", async () => {
    const { source } = fakeSource();
    const { cafes, fallback } = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: [],
    });
    expect(fallback).toBe(true);
    expect(cafes).toHaveLength(5);
  });

  it("never returns a retired café, even if the source does", async () => {
    const { source } = fakeSource();
    const matched = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: DEFAULT_TERMS,
    });
    const all = await getSeasonalCafes(source, { seasonId: SEASON, tags: [] });
    expect(matched.cafes.map((c) => c.id)).not.toContain("cafe-r");
    expect(all.cafes.map((c) => c.id)).not.toContain("cafe-r");
  });

  it("returns no cafés for a season without live cafés", async () => {
    const { source } = fakeSource({ cafes: [] });
    const { cafes } = await getSeasonalCafes(source, {
      seasonId: SEASON,
      tags: DEFAULT_TERMS,
    });
    expect(cafes).toEqual([]);
  });
});

describe("AC 7.2 step 2 — searchCafeReviews(cafeIds, keywords)", () => {
  it("returns every note for those cafés, newest first, flagging keyword matches", async () => {
    const { source } = fakeSource();
    const { reviews } = await searchCafeReviews(source, {
      cafeIds: ["cafe-a", "cafe-b"],
      keywords: ["quiet"],
    });
    expect(reviews).toEqual([
      { cafeId: "cafe-a", note: REVIEWS[0]?.note, matched: true },
      { cafeId: "cafe-a", note: REVIEWS[1]?.note, matched: true },
      { cafeId: "cafe-b", note: REVIEWS[2]?.note, matched: false },
    ]);
  });

  it("matches whole words, ignoring case", async () => {
    const { source } = fakeSource();
    const jazz = await searchCafeReviews(source, {
      cafeIds: ["cafe-b"],
      keywords: ["JAZZ"],
    });
    expect(jazz.reviews.map((r) => r.matched)).toEqual([true]);

    const partial = await searchCafeReviews(source, {
      cafeIds: ["cafe-a"],
      keywords: ["fruit"],
    });
    expect(partial.reviews.map((r) => r.matched)).toEqual([false, false]);
  });

  it("matches nothing when there are no keywords", async () => {
    const { source } = fakeSource();
    const { reviews } = await searchCafeReviews(source, {
      cafeIds: ["cafe-a"],
      keywords: [],
    });
    expect(reviews.map((r) => r.matched)).toEqual([false, false]);
  });

  it("passes source errors through to the caller", async () => {
    const { source } = fakeSource({ error: new Error("timeout") });
    await expect(
      searchCafeReviews(source, { cafeIds: ["cafe-a"], keywords: [] })
    ).rejects.toThrow("timeout");
  });

  it("does not query the source for an empty café list", async () => {
    const { source } = fakeSource();
    const { reviews } = await searchCafeReviews(source, {
      cafeIds: [],
      keywords: ["quiet"],
    });
    expect(reviews).toEqual([]);
    expect(source.listReviews).not.toHaveBeenCalled();
  });
});

describe("withReviewCache — one review query per route-planning run", () => {
  it("lets step 2 reuse the reviews step 1 fetched for the same cafés", async () => {
    const { source } = fakeSource();
    const cached = withReviewCache(source);
    const seasonal = await getSeasonalCafes(cached, {
      seasonId: SEASON,
      tags: DEFAULT_TERMS,
    });
    const { reviews } = await searchCafeReviews(cached, {
      cafeIds: seasonal.cafes.map((c) => c.id),
      keywords: ["jasmine"],
    });
    expect(source.listReviews).toHaveBeenCalledTimes(1);
    expect(reviews.length).toBeGreaterThan(0);
  });

  it("returns the same reviews as the uncached source", async () => {
    const { source } = fakeSource();
    const ids = ["cafe-a", "cafe-c"];
    expect(await withReviewCache(source).listReviews(ids)).toEqual(
      await fakeSource().source.listReviews(ids)
    );
  });

  it("treats the same cafés in another order as the same query", async () => {
    const { source } = fakeSource();
    const cached = withReviewCache(source);
    await cached.listReviews(["cafe-a", "cafe-c"]);
    await cached.listReviews(["cafe-c", "cafe-a"]);
    expect(source.listReviews).toHaveBeenCalledTimes(1);
  });

  it("queries again for a different set of cafés", async () => {
    const { source } = fakeSource();
    const cached = withReviewCache(source);
    await cached.listReviews(["cafe-a"]);
    await cached.listReviews(["cafe-a", "cafe-b"]);
    expect(source.listReviews).toHaveBeenCalledTimes(2);
  });

  it("passes live-café reads straight through", async () => {
    const { source } = fakeSource();
    await withReviewCache(source).listLiveCafes(SEASON);
    expect(source.listLiveCafes).toHaveBeenCalledWith(SEASON);
  });
});

describe("AC 7.1 — free-text keywords", () => {
  it("lowercases, splits on punctuation and dedupes, keeping first-seen order", () => {
    expect(
      extractKeywords("Quiet reading and fruity pour-over, QUIET jazz")
    ).toEqual(["quiet", "reading", "fruity", "pour", "over", "jazz"]);
  });

  it("drops stopwords and words shorter than 3 letters", () => {
    expect(extractKeywords("I want to find the best espresso for me")).toEqual([
      "best",
      "espresso",
    ]);
  });

  it("ignores markup characters", () => {
    expect(extractKeywords("<script>jazz</script>")).toEqual([
      "script",
      "jazz",
    ]);
  });

  it("keeps letters outside ASCII", () => {
    expect(extractKeywords("Café crème brûlée")).toEqual([
      "café",
      "crème",
      "brûlée",
    ]);
  });

  it("caps the list at 12 keywords", () => {
    expect(MAX_KEYWORDS).toBe(12);
    const words = Array.from({ length: 20 }, (_, i) => `word${i}x`).join(" ");
    expect(extractKeywords(words)).toHaveLength(12);
  });

  it("returns nothing for an empty prompt", () => {
    expect(extractKeywords("")).toEqual([]);
    expect(extractKeywords("   ")).toEqual([]);
  });
});

describe("AC 7.2 step 3 — calculateRouteOrder(cafes)", () => {
  function routeCafe(id: string, lngDeg: number, score: number): RouteCafe {
    return {
      id,
      name: `Café ${id}`,
      latitude: 0,
      longitude: lngDeg,
      score,
      citation: `Note for ${id}`,
    };
  }

  const cafes = [
    routeCafe("far", 0.03, 3),
    routeCafe("start", 0, 5),
    routeCafe("near", 0.01, 1),
  ];

  it("orders stops by nearest neighbour from the highest score", () => {
    const { stops } = calculateRouteOrder({ cafes, mode: "foot" });
    expect(stops.map((s) => s.cafeId)).toEqual(["start", "near", "far"]);
  });

  it("returns a 0 km first leg, street-distance legs, names and citations", () => {
    const { stops } = calculateRouteOrder({ cafes, mode: "foot" });
    const oneHundredth = ((2 * Math.PI * 6371) / 360) * 0.01 * 1.25;
    expect(stops[0]).toEqual({
      cafeId: "start",
      name: "Café start",
      legKm: 0,
      citation: "Note for start",
    });
    expect(stops[1]?.legKm).toBeCloseTo(oneHundredth, 6);
    expect(stops[2]?.legKm).toBeCloseTo(2 * oneHundredth, 6);
  });

  it("totals the distance and travel plus 20 min dwell per stop", () => {
    const foot = calculateRouteOrder({ cafes, mode: "foot" });
    const legSum = foot.stops.reduce((sum, s) => sum + s.legKm, 0);
    expect(foot.totalKm).toBeCloseTo(legSum, 10);
    expect(foot.totalMinutes).toBeCloseTo((legSum / 4.8) * 60 + 3 * 20, 6);

    const bike = calculateRouteOrder({ cafes, mode: "bike" });
    expect(bike.totalKm).toBeCloseTo(legSum, 10);
    expect(bike.totalMinutes).toBeCloseTo((legSum / 14) * 60 + 3 * 20, 6);
  });

  it("agrees with routeMinutes from geo", () => {
    const fixtureRoute = CAFES.slice(0, 3).map((c, i) => ({
      id: c.id,
      name: c.name,
      latitude: c.latitude,
      longitude: c.longitude,
      score: 5 - i,
      citation: "",
    }));
    const { totalMinutes, stops } = calculateRouteOrder({
      cafes: fixtureRoute,
      mode: "bike",
    });
    const ordered = stops.flatMap((s) =>
      fixtureRoute.filter((c) => c.id === s.cafeId)
    );
    expect(ordered).toHaveLength(3);
    expect(totalMinutes).toBeCloseTo(routeMinutes(ordered, "bike"), 10);
  });

  it("handles one stop and no stops", () => {
    expect(
      calculateRouteOrder({ cafes: [routeCafe("solo", 0, 1)], mode: "foot" })
    ).toEqual({
      stops: [
        {
          cafeId: "solo",
          name: "Café solo",
          legKm: 0,
          citation: "Note for solo",
        },
      ],
      totalKm: 0,
      totalMinutes: 20,
    });
    expect(calculateRouteOrder({ cafes: [], mode: "foot" })).toEqual({
      stops: [],
      totalKm: 0,
      totalMinutes: 0,
    });
  });
});
