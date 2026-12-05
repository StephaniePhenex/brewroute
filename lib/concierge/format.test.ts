// @vitest-environment node
import { describe, expect, it } from "vitest";
import { formatKm, formatMinutes, routeHref, STEP_INTERVAL_MS } from "./format";

describe("AC 7.4 — itinerary formatting", () => {
  it("formats minutes as min, or h and min from an hour up", () => {
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(47.4)).toBe("47 min");
    expect(formatMinutes(59.6)).toBe("1 h");
    expect(formatMinutes(95)).toBe("1 h 35 min");
    expect(formatMinutes(120)).toBe("2 h");
  });

  it("formats kilometres to one decimal", () => {
    expect(formatKm(0)).toBe("0.0 km");
    expect(formatKm(1.25)).toBe("1.3 km");
    expect(formatKm(12)).toBe("12.0 km");
  });
});

describe("AC 7.2 — step log pacing", () => {
  it("reveals one tool step every 650 ms", () => {
    expect(STEP_INTERVAL_MS).toBe(650);
  });
});

describe("AC 7.5 — Show route on map link", () => {
  it("links to EXPLORE with the stop ids in route order", () => {
    expect(
      routeHref([
        { cafeId: "11111111-2222-4333-8444-555555555555" },
        { cafeId: "66666666-2222-4333-8444-555555555555" },
      ])
    ).toBe(
      "/?route=11111111-2222-4333-8444-555555555555,66666666-2222-4333-8444-555555555555"
    );
  });

  it("links to plain EXPLORE for an empty route", () => {
    expect(routeHref([])).toBe("/");
  });
});
