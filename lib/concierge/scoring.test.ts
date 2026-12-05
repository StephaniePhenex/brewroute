// @vitest-environment node
import { describe, expect, it } from "vitest";
import { routeMinutes } from "./geo";
import {
  citationFor,
  MAX_CANDIDATES,
  pruneToBudget,
  scoreCafe,
  tagMatches,
  tagOverlap,
  topCandidates,
} from "./scoring";

interface Candidate {
  id: string;
  latitude: number;
  longitude: number;
  score: number;
}

/** Equator points: 0.01° of longitude ≈ 1.39 km of street distance. */
function candidate(id: string, score: number, lngDeg = 0): Candidate {
  return { id, latitude: 0, longitude: lngDeg, score };
}

function ids(list: readonly { id: string }[]): string[] {
  return list.map((c) => c.id).sort();
}

describe("AC 7.3 — café score", () => {
  it("is avgRating + 1.2 × matchingNotes + 0.6 × tagOverlap", () => {
    expect(
      scoreCafe({ avgRating: 4.5, matchingNotes: 2, tagOverlap: 1 })
    ).toBeCloseTo(4.5 + 2.4 + 0.6, 10);
  });

  it("scores an unrated café as 3", () => {
    expect(
      scoreCafe({ avgRating: null, matchingNotes: 0, tagOverlap: 0 })
    ).toBe(3);
    expect(
      scoreCafe({ avgRating: null, matchingNotes: 1, tagOverlap: 2 })
    ).toBeCloseTo(3 + 1.2 + 1.2, 10);
  });
});

describe("AC 7.1 / AC 7.3 — tag matching", () => {
  it("matches a chip to the same tag, ignoring case", () => {
    expect(tagMatches("Quiet / Reading", "Quiet / Reading")).toBe(true);
    expect(tagMatches("quiet", "QUIET")).toBe(true);
  });

  it("matches a free-text keyword to a whole word of a tag", () => {
    expect(tagMatches("Quiet / Reading", "quiet")).toBe(true);
    expect(tagMatches("Fruity / floral", "Floral")).toBe(true);
    expect(tagMatches("Cold brew", "brew")).toBe(true);
  });

  it("does not match part of a word or an unrelated tag", () => {
    expect(tagMatches("Quiet / Reading", "read")).toBe(false);
    expect(tagMatches("Jazz", "Quiet / Reading")).toBe(false);
    expect(tagMatches("Jazz", "")).toBe(false);
  });

  it("counts each café tag matched by at least one term once", () => {
    const tags = ["Quiet / Reading", "Fruity / floral", "Workspace"];
    expect(tagOverlap(tags, ["Quiet / Reading", "quiet", "floral"])).toBe(2);
    expect(tagOverlap(tags, [])).toBe(0);
    expect(tagOverlap([], ["quiet"])).toBe(0);
  });
});

describe("AC 7.3 — keep the top 4 candidates", () => {
  it("keeps the 4 highest scores, highest first", () => {
    expect(MAX_CANDIDATES).toBe(4);
    const top = topCandidates([
      candidate("a", 3),
      candidate("b", 6),
      candidate("c", 4),
      candidate("d", 5.5),
      candidate("e", 2),
      candidate("f", 4.2),
    ]);
    expect(top.map((c) => c.id)).toEqual(["b", "d", "f", "c"]);
  });

  it("breaks equal scores by id so the cut is deterministic", () => {
    const top = topCandidates([
      candidate("e", 4),
      candidate("d", 4),
      candidate("c", 4),
      candidate("b", 4),
      candidate("a", 4),
    ]);
    expect(top.map((c) => c.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps everyone when there are fewer than 4", () => {
    expect(topCandidates([candidate("a", 1)]).map((c) => c.id)).toEqual(["a"]);
    expect(topCandidates([])).toEqual([]);
  });
});

describe("AC 7.3 — prune to the time budget", () => {
  const close = [
    candidate("a", 6, 0),
    candidate("b", 5, 0.001),
    candidate("c", 4, 0.002),
    candidate("d", 3, 0.003),
  ];

  it("keeps all stops when the route already fits", () => {
    // 4 × 20 min dwell + ~5 min walking ≤ 120.
    expect(ids(pruneToBudget(close, 120, "foot"))).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("drops the lowest score first until the route fits", () => {
    // 80 min of dwell alone exceeds 60; 3 stops (60 + walking) still do.
    const kept = pruneToBudget(close, 60, "foot");
    expect(ids(kept)).toEqual(["a", "b"]);
    expect(routeMinutes(kept, "foot")).toBeLessThanOrEqual(60);
  });

  it("drops a high-scoring stop only after every lower one is gone", () => {
    const kept = pruneToBudget(
      [candidate("top", 9, 0), candidate("low", 1, 0.001)],
      30,
      "foot"
    );
    expect(ids(kept)).toEqual(["top"]);
  });

  it("always leaves at least one stop, even when that stop is over budget", () => {
    const far = [candidate("a", 5, 0), candidate("b", 4, 1)];
    const kept = pruneToBudget(far, 60, "bike");
    expect(ids(kept)).toEqual(["a"]);
    expect(pruneToBudget([candidate("solo", 1)], 10, "foot")).toHaveLength(1);
  });

  it("biking fits more stops than walking over the same distance", () => {
    // Legs of ~2.8 km: 3 stops walk in ~130 min, bike in ~84 min.
    const spread = [
      candidate("a", 6, 0),
      candidate("b", 5, 0.02),
      candidate("c", 4, 0.04),
    ];
    expect(pruneToBudget(spread, 90, "foot").length).toBeLessThan(
      pruneToBudget(spread, 90, "bike").length
    );
    expect(ids(pruneToBudget(spread, 90, "bike"))).toEqual(["a", "b", "c"]);
  });

  it("returns an empty list for no candidates", () => {
    expect(pruneToBudget([], 120, "foot")).toEqual([]);
  });
});

describe("AC 7.4 — stop citation", () => {
  const hits = [
    { cafeId: "a", note: "Burnt and bitter, loud room.", matched: false },
    {
      cafeId: "a",
      note: "Fruity Kenyan pour-over, quiet nook.",
      matched: true,
    },
    { cafeId: "a", note: "Floral Gesha, very quiet.", matched: true },
    { cafeId: "b", note: "Quiet and fruity everything.", matched: true },
  ];

  it("cites the first matching community note for that café", () => {
    expect(citationFor("a", hits, 4.2)).toBe(
      "Fruity Kenyan pour-over, quiet nook."
    );
  });

  it("falls back to the café rating when no note matches", () => {
    expect(citationFor("c", hits, 4.25)).toBe("Rated 4.3 / 5");
    expect(citationFor("c", hits, 4)).toBe("Rated 4.0 / 5");
  });

  it("says No ratings yet for an unrated café without a matching note", () => {
    expect(citationFor("c", hits, null)).toBe("No ratings yet");
  });
});
