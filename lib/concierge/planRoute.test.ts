// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import {
  DEFAULT_FLAVORS,
  DEFAULT_MODE,
  DEFAULT_MOODS,
  DEFAULT_TIME_BUDGET,
  NARRATIVE_MAX,
  parseConciergeInput,
  planRoute,
  PROMPT_MAX,
  TIME_BUDGETS,
  type ConciergeNarrator,
  type PlanRouteDeps,
  type PlanRouteResult,
} from "./planRoute";
import { fakeSource, REVIEWS, SEASON } from "./testFixtures";

function deps(overrides: Partial<PlanRouteDeps> = {}) {
  const { source, calls } = fakeSource();
  const logError = vi.fn();
  const built: PlanRouteDeps = {
    isSignedIn: vi.fn(async () => true),
    getActiveSeasonId: vi.fn(async () => SEASON),
    getSource: vi.fn(() => source),
    consumeRateLimit: vi.fn(async () => ({
      allowed: true,
      retryAfterSeconds: 0,
    })),
    logError,
    ...overrides,
  };
  return { deps: built, source, calls, logError };
}

function expectOk(result: PlanRouteResult) {
  if (result.status !== 200) {
    throw new Error(`expected 200, got ${JSON.stringify(result)}`);
  }
  return result;
}

describe("AC 7.1 — concierge input defaults and validation", () => {
  it("defaults to Quiet / Reading, Fruity / floral, 120 minutes on foot", () => {
    expect(DEFAULT_MOODS).toEqual(["Quiet / Reading"]);
    expect(DEFAULT_FLAVORS).toEqual(["Fruity / floral"]);
    expect(TIME_BUDGETS).toEqual([60, 90, 120, 180]);
    expect(DEFAULT_TIME_BUDGET).toBe(120);
    expect(DEFAULT_MODE).toBe("foot");
    expect(parseConciergeInput({})).toEqual({
      ok: true,
      data: {
        prompt: "",
        moods: ["Quiet / Reading"],
        flavors: ["Fruity / floral"],
        timeBudget: 120,
        mode: "foot",
      },
    });
  });

  it("validates anything that isn't a plain object as {}", () => {
    expect(parseConciergeInput(null)).toEqual(parseConciergeInput({}));
    expect(parseConciergeInput(["jazz"])).toEqual(parseConciergeInput({}));
  });

  it.each([60, 90, 120, 180])("accepts a %i-minute budget", (timeBudget) => {
    const result = parseConciergeInput({ timeBudget });
    expect(result.ok && result.data.timeBudget).toBe(timeBudget);
  });

  it.each([45, 0, 120.5, 240, "120", null])(
    "rejects a %p-minute budget with a timeBudget error (400)",
    (timeBudget) => {
      const result = parseConciergeInput({ timeBudget });
      expect(result.ok).toBe(false);
      expect(!result.ok && result.fieldErrors.timeBudget).toEqual(
        expect.any(String)
      );
    }
  );

  it("accepts foot or bike and rejects any other mode", () => {
    const bike = parseConciergeInput({ mode: "bike" });
    expect(bike.ok && bike.data.mode).toBe("bike");
    for (const mode of ["car", "FOOT", 1]) {
      const result = parseConciergeInput({ mode });
      expect(!result.ok && result.fieldErrors.mode).toEqual(expect.any(String));
    }
  });

  it("trims the prompt and strips < and >", () => {
    const result = parseConciergeInput({ prompt: "  <b>jazz</b> nights  " });
    expect(result.ok && result.data.prompt).toBe("bjazz/b nights");
  });

  it(`caps the prompt at ${PROMPT_MAX} characters`, () => {
    expect(PROMPT_MAX).toBe(500);
    expect(parseConciergeInput({ prompt: "é".repeat(500) }).ok).toBe(true);
    const long = parseConciergeInput({ prompt: "a".repeat(501) });
    expect(!long.ok && long.fieldErrors.prompt).toEqual(expect.any(String));
  });

  it("allows deselecting every chip but rejects malformed chip lists", () => {
    const none = parseConciergeInput({ moods: [], flavors: [] });
    expect(none.ok && none.data).toMatchObject({ moods: [], flavors: [] });

    const notList = parseConciergeInput({ moods: "Jazz" });
    expect(!notList.ok && notList.fieldErrors.moods).toEqual(
      expect.any(String)
    );
    const tooLong = parseConciergeInput({ flavors: ["x".repeat(41)] });
    expect(!tooLong.ok && tooLong.fieldErrors.flavors).toEqual(
      expect.any(String)
    );
    const tooMany = parseConciergeInput({
      moods: Array.from({ length: 9 }, (_, i) => `Mood ${i}`),
    });
    expect(!tooMany.ok && tooMany.fieldErrors.moods).toEqual(
      expect.any(String)
    );
  });

  it("sanitizes chips and drops ones that are blank after sanitizing", () => {
    const result = parseConciergeInput({ moods: ["  <Jazz>  ", "<>", "  "] });
    expect(result.ok && result.data.moods).toEqual(["Jazz"]);
  });

  it("drops unknown keys such as seasonId", () => {
    const result = parseConciergeInput({ seasonId: "other", userId: "u" });
    expect(result.ok && Object.keys(result.data).sort()).toEqual([
      "flavors",
      "mode",
      "moods",
      "prompt",
      "timeBudget",
    ]);
  });
});

describe("planRoute — access and validation order", () => {
  it("sends a signed-out explorer to sign-in with 302 before validating", async () => {
    const { deps: d } = deps({ isSignedIn: vi.fn(async () => false) });
    const result = await planRoute({ timeBudget: 45 }, d);
    expect(result).toEqual({
      status: 302,
      location: "/sign-in?redirect_url=%2Fconcierge",
    });
    expect(d.consumeRateLimit).not.toHaveBeenCalled();
    expect(d.getActiveSeasonId).not.toHaveBeenCalled();
    expect(d.getSource).not.toHaveBeenCalled();
  });

  it("returns 400 with field errors before any query", async () => {
    const { deps: d } = deps();
    const result = await planRoute({ timeBudget: 45, mode: "car" }, d);
    expect(result.status).toBe(400);
    expect(result.status === 400 && result.fieldErrors).toEqual({
      timeBudget: expect.any(String),
      mode: expect.any(String),
    });
    expect(d.consumeRateLimit).not.toHaveBeenCalled();
    expect(d.getActiveSeasonId).not.toHaveBeenCalled();
    expect(d.getSource).not.toHaveBeenCalled();
  });

  it("returns 400 with a form error when no season is active", async () => {
    const { deps: d } = deps({ getActiveSeasonId: vi.fn(async () => null) });
    const result = await planRoute({}, d);
    expect(result).toEqual({
      status: 400,
      fieldErrors: {},
      formError: expect.any(String),
    });
    expect(d.getSource).not.toHaveBeenCalled();
  });
});

describe("Issue #31 — per-user rate limit", () => {
  const denied = (retryAfterSeconds: number) =>
    vi.fn(async () => ({ allowed: false, retryAfterSeconds }));

  it("consumes the limit after validation and before the season lookup", async () => {
    const order: string[] = [];
    const { deps: d } = deps({
      consumeRateLimit: vi.fn(async () => {
        order.push("consumeRateLimit");
        return { allowed: true, retryAfterSeconds: 0 };
      }),
      getActiveSeasonId: vi.fn(async () => {
        order.push("getActiveSeasonId");
        return SEASON;
      }),
    });
    expectOk(await planRoute({}, d));
    expect(order).toEqual(["consumeRateLimit", "getActiveSeasonId"]);
    expect(d.consumeRateLimit).toHaveBeenCalledTimes(1);
  });

  it("returns 429 with a form error before any query or Claude call", async () => {
    const narrate = vi.fn(async () => "never");
    const { deps: d, logError } = deps({
      consumeRateLimit: denied(240),
      narrator: { narrate },
    });
    const result = await planRoute({}, d);
    expect(result).toEqual({
      status: 429,
      formError:
        "You've planned a lot of routes. Try again in about 4 minutes.",
    });
    expect(d.getActiveSeasonId).not.toHaveBeenCalled();
    expect(d.getSource).not.toHaveBeenCalled();
    expect(narrate).not.toHaveBeenCalled();
    // A09: only the step and that the limit was hit; no user id or prompt.
    expect(logError).toHaveBeenCalledWith("rateLimit", "429");
  });

  it.each([
    [1, "about 1 minute"],
    [60, "about 1 minute"],
    [61, "about 2 minutes"],
    [600, "about 10 minutes"],
  ])("rounds a %is retry-after up to %s", async (seconds, wording) => {
    const { deps: d } = deps({ consumeRateLimit: denied(seconds) });
    const result = await planRoute({}, d);
    expect(result.status === 429 && result.formError).toContain(wording);
  });

  it("still plans the route but skips narration when the limiter fails", async () => {
    const narrate = vi.fn(async () => "never");
    const { deps: d, logError } = deps({
      consumeRateLimit: vi.fn(async () => {
        throw new DatabaseError("08006", "connection failure");
      }),
      narrator: { narrate },
    });
    const result = expectOk(await planRoute({}, d));
    expect(result.itinerary.stops).toHaveLength(3);
    expect(result.narrative).toBeNull();
    expect(narrate).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith("rateLimit", "08006");
  });

  it("narrates as before when the limit allows the call", async () => {
    const narrate = vi.fn(async () => "Off you go.");
    const { deps: d } = deps({ narrator: { narrate } });
    expect(expectOk(await planRoute({}, d)).narrative).toBe("Off you go.");
  });
});

describe("AC 7.2 — the three tools run in order with a visible step log", () => {
  it("logs getSeasonalCafes, searchCafeReviews, then calculateRouteOrder", async () => {
    const { deps: d, calls } = deps();
    const result = expectOk(await planRoute({}, d));
    expect(result.steps.map((s) => s.tool)).toEqual([
      "getSeasonalCafes",
      "searchCafeReviews",
      "calculateRouteOrder",
    ]);
    for (const step of result.steps) {
      expect(step.detail).toEqual(expect.any(String));
      expect(step.detail.length).toBeGreaterThan(0);
    }
    expect(calls[0]).toBe("listLiveCafes");
  });

  it("queries reviews once per run, shared by getSeasonalCafes and searchCafeReviews", async () => {
    const { deps: d, source, calls } = deps();
    const result = expectOk(await planRoute({}, d));
    expect(source.listReviews).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(["listLiveCafes", "listReviews"]);
    expect(result.steps.map((s) => s.tool)).toEqual([
      "getSeasonalCafes",
      "searchCafeReviews",
      "calculateRouteOrder",
    ]);
  });

  it("still plans a route when no tag matches (fallback to all live cafés)", async () => {
    const { deps: d } = deps();
    const result = expectOk(
      await planRoute(
        { moods: ["Espresso tonic"], flavors: [], timeBudget: 180 },
        d
      )
    );
    // 5 live cafés, none matching: the top 4 by rating survive.
    expect(result.itinerary.stops.map((s) => s.cafeId).sort()).toEqual([
      "cafe-a",
      "cafe-b",
      "cafe-c",
      "cafe-d",
    ]);
  });
});

describe("AC 7.3 / AC 7.4 — scored, pruned, ordered itinerary", () => {
  it("plans the default request: a → d → c with cited notes", async () => {
    const { deps: d } = deps();
    const { itinerary, narrative } = expectOk(await planRoute({}, d));
    // Scores: a 8.1, c 6.1, d 5.8 (b and e do not match the default chips).
    expect(itinerary.stops.map((s) => s.cafeId)).toEqual([
      "cafe-a",
      "cafe-d",
      "cafe-c",
    ]);
    expect(itinerary.stops.map((s) => s.citation)).toEqual([
      REVIEWS[0]?.note,
      REVIEWS[4]?.note,
      REVIEWS[3]?.note,
    ]);
    expect(itinerary.stops[0]?.name).toBe("Paper Lantern");
    expect(itinerary.stops[0]?.legKm).toBe(0);
    expect(itinerary).toMatchObject({ timeBudget: 120, mode: "foot" });
    expect(itinerary.totalKm).toBeCloseTo(
      itinerary.stops.reduce((sum, s) => sum + s.legKm, 0),
      10
    );
    expect(itinerary.totalMinutes).toBeLessThanOrEqual(120);
    expect(narrative).toBeNull();
  });

  it("drops the lowest score to fit a 60-minute walk", async () => {
    const { deps: d } = deps();
    const { itinerary } = expectOk(await planRoute({ timeBudget: 60 }, d));
    expect(itinerary.stops.map((s) => s.cafeId)).toEqual(["cafe-a", "cafe-c"]);
    expect(itinerary.totalMinutes).toBeLessThanOrEqual(60);
  });

  it("biking the same stops is faster than walking", async () => {
    const foot = expectOk(await planRoute({ mode: "foot" }, deps().deps));
    const bike = expectOk(await planRoute({ mode: "bike" }, deps().deps));
    expect(bike.itinerary.mode).toBe("bike");
    expect(bike.itinerary.stops.map((s) => s.cafeId)).toEqual(
      foot.itinerary.stops.map((s) => s.cafeId)
    );
    expect(bike.itinerary.totalMinutes).toBeLessThan(
      foot.itinerary.totalMinutes
    );
  });

  it("uses free-text keywords to match tags (AC 7.1)", async () => {
    const { deps: d } = deps();
    const { itinerary } = expectOk(
      await planRoute(
        { prompt: "live jazz tonight", moods: [], flavors: [] },
        d
      )
    );
    expect(itinerary.stops.map((s) => s.cafeId)).toEqual(["cafe-b"]);
    expect(itinerary.stops[0]?.citation).toBe(REVIEWS[2]?.note);
  });

  it("cites the café rating when no note matches", async () => {
    const { deps: d } = deps();
    const { itinerary } = expectOk(
      await planRoute({ moods: ["Workspace"], flavors: [] }, d)
    );
    // No note mentions "workspace"; c (4.3 + 0.6) outranks d (4.0 + 0.6).
    expect(itinerary.stops).toEqual([
      expect.objectContaining({ cafeId: "cafe-c", citation: "Rated 4.3 / 5" }),
      expect.objectContaining({ cafeId: "cafe-d", citation: "Rated 4.0 / 5" }),
    ]);
  });

  it("returns an empty itinerary when the season has no live cafés", async () => {
    const { source } = fakeSource({ cafes: [] });
    const { deps: d } = deps({ getSource: () => source });
    const { itinerary } = expectOk(await planRoute({}, d));
    expect(itinerary).toMatchObject({ stops: [], totalKm: 0, totalMinutes: 0 });
  });
});

describe("planRoute — the model narrates but never routes", () => {
  it("returns the narrator's text and passes it the request and itinerary", async () => {
    const narrate = vi.fn(async () => "Start slow at Paper Lantern.");
    const { deps: d } = deps({ narrator: { narrate } });
    const result = expectOk(await planRoute({ prompt: "rainy day" }, d));
    expect(result.narrative).toBe("Start slow at Paper Lantern.");
    expect(narrate).toHaveBeenCalledTimes(1);
    expect(narrate).toHaveBeenCalledWith({
      prompt: "rainy day",
      moods: ["Quiet / Reading"],
      flavors: ["Fruity / floral"],
      itinerary: result.itinerary,
    });
  });

  it("keeps its own stop order even if the narrator mutates what it was given", async () => {
    const narrator: ConciergeNarrator = {
      narrate: async ({ itinerary }) => {
        itinerary.stops.reverse();
        itinerary.totalMinutes = 0;
        return "Reordered!";
      },
    };
    const { deps: d } = deps({ narrator });
    const { itinerary } = expectOk(await planRoute({}, d));
    expect(itinerary.stops.map((s) => s.cafeId)).toEqual([
      "cafe-a",
      "cafe-d",
      "cafe-c",
    ]);
    expect(itinerary.totalMinutes).toBeGreaterThan(0);
  });

  it("still returns the route with a null narrative when the narrator fails", async () => {
    const narrator: ConciergeNarrator = {
      narrate: vi.fn(async () => {
        throw new Error("overloaded");
      }),
    };
    const { deps: d, logError } = deps({ narrator });
    const result = expectOk(await planRoute({}, d));
    expect(result.narrative).toBeNull();
    expect(result.itinerary.stops).toHaveLength(3);
    expect(logError).toHaveBeenCalledWith("narrate", undefined);
  });

  it("does not call the narrator for an empty itinerary", async () => {
    const narrate = vi.fn(async () => "Nothing to see.");
    const { source } = fakeSource({ cafes: [] });
    const { deps: d } = deps({
      getSource: () => source,
      narrator: { narrate },
    });
    const result = expectOk(await planRoute({}, d));
    expect(result.narrative).toBeNull();
    expect(narrate).not.toHaveBeenCalled();
  });
});

describe("planRoute — database failures", () => {
  it("returns 500, logs only the step and error code, and skips the narrator", async () => {
    const { source } = fakeSource({
      error: new DatabaseError("57014", "canceling statement due to timeout"),
    });
    const narrate = vi.fn(async () => "never");
    const { deps: d, logError } = deps({
      getSource: () => source,
      narrator: { narrate },
    });
    const result = await planRoute({}, d);
    expect(result).toEqual({ status: 500, formError: expect.any(String) });
    expect(logError).toHaveBeenCalledWith("getSeasonalCafes", "57014");
    expect(narrate).not.toHaveBeenCalled();
  });

  it("logs an undefined code for errors that aren't DatabaseErrors", async () => {
    const { source } = fakeSource({ error: new Error("socket hang up") });
    const { deps: d, logError } = deps({ getSource: () => source });
    const result = await planRoute({}, d);
    expect(result.status).toBe(500);
    expect(logError).toHaveBeenCalledWith("getSeasonalCafes", undefined);
  });

  it("returns 500 when the active-season lookup fails", async () => {
    const { deps: d, logError } = deps({
      getActiveSeasonId: vi.fn(async () => {
        throw new DatabaseError("08006", "connection failure");
      }),
    });
    const result = await planRoute({}, d);
    expect(result.status).toBe(500);
    expect(logError).toHaveBeenCalledWith("getActiveSeason", "08006");
  });
});

describe("planRoute — step log wording and logging defaults", () => {
  it("says so in the log when no chips or keywords were given", async () => {
    const { deps: d } = deps();
    const { steps } = expectOk(
      await planRoute({ moods: [], flavors: [], prompt: "" }, d)
    );
    expect(steps[0]?.detail).toMatch(/no tags/);
    expect(steps[0]?.detail).toMatch(/all 5 live cafés/);
    expect(steps[1]?.detail).toMatch(/no keywords/);
  });

  it(`clips a long narration to ${600} characters on the server`, async () => {
    expect(NARRATIVE_MAX).toBe(600);
    const { deps: d } = deps({
      narrator: { narrate: async () => "word ".repeat(400) },
    });
    const { narrative } = expectOk(await planRoute({}, d));
    expect([...(narrative ?? "")].length).toBeLessThanOrEqual(600);
    expect(narrative).toMatch(/…$/);
  });

  it("treats a blank narration as no narrative", async () => {
    const { deps: d } = deps({ narrator: { narrate: async () => "   " } });
    expect(expectOk(await planRoute({}, d)).narrative).toBeNull();
  });

  it("logs to the server console with only the step and code by default", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { source } = fakeSource({ error: new Error("secret detail") });
    const { deps: d } = deps({ getSource: () => source });
    delete d.logError;
    await planRoute({}, d);
    expect(spy).toHaveBeenCalledWith(
      "[concierge.getSeasonalCafes] failed (code unknown)"
    );
    expect(JSON.stringify(spy.mock.calls)).not.toContain("secret detail");
    spy.mockRestore();
  });
});
