// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  DWELL_MINUTES,
  EARTH_RADIUS_KM,
  haversineKm,
  legKms,
  orderStops,
  routeMinutes,
  SPEED_KMH,
  STREET_FACTOR,
  streetKm,
  travelMinutes,
  type RoutePoint,
} from "./geo";

const LONDON = { lat: 51.5074, lng: -0.1278 };
const PARIS = { lat: 48.8566, lng: 2.3522 };

/** Points on the equator, where 1° of longitude is a fixed distance. */
function point(id: string, lngDeg: number, score = 3): RoutePoint {
  return { id, latitude: 0, longitude: lngDeg, score };
}

const ONE_DEGREE_KM = (2 * Math.PI * EARTH_RADIUS_KM) / 360;

describe("AC 7.3 — Haversine distance", () => {
  it("uses the mean Earth radius of 6371 km", () => {
    expect(EARTH_RADIUS_KM).toBe(6371);
  });

  it("is 0 between a point and itself", () => {
    expect(haversineKm(LONDON, LONDON)).toBe(0);
  });

  it("is symmetric", () => {
    expect(haversineKm(LONDON, PARIS)).toBeCloseTo(
      haversineKm(PARIS, LONDON),
      10
    );
  });

  it("measures 1° of longitude on the equator as ~111.19 km", () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(
      111.19,
      2
    );
  });

  it("measures London → Paris as ~343.5 km", () => {
    expect(haversineKm(LONDON, PARIS)).toBeCloseTo(343.5, 0);
  });
});

describe("AC 7.3 — street distance and travel time", () => {
  it("multiplies the straight line by the 1.25 street factor", () => {
    expect(STREET_FACTOR).toBe(1.25);
    expect(streetKm(LONDON, PARIS)).toBeCloseTo(
      haversineKm(LONDON, PARIS) * 1.25,
      10
    );
  });

  it("walks at 4.8 km/h and bikes at 14 km/h", () => {
    expect(SPEED_KMH).toEqual({ foot: 4.8, bike: 14 });
    expect(travelMinutes(4.8, "foot")).toBeCloseTo(60, 10);
    expect(travelMinutes(1.2, "foot")).toBeCloseTo(15, 10);
    expect(travelMinutes(14, "bike")).toBeCloseTo(60, 10);
    expect(travelMinutes(3.5, "bike")).toBeCloseTo(15, 10);
  });

  it("takes no time to travel 0 km", () => {
    expect(travelMinutes(0, "foot")).toBe(0);
  });
});

describe("AC 7.2 — nearest-neighbour stop order", () => {
  it("returns an empty route for no stops", () => {
    expect(orderStops([])).toEqual([]);
  });

  it("starts at the highest score, then visits the nearest unvisited stop", () => {
    const ordered = orderStops([
      point("far", 3, 3),
      point("start", 0, 5),
      point("near", 1, 1),
      point("mid", 2, 2),
    ]);
    expect(ordered.map((p) => p.id)).toEqual(["start", "near", "mid", "far"]);
  });

  it("breaks a tie for the start by id, so the order is deterministic", () => {
    const ordered = orderStops([point("b", 0, 4), point("a", 5, 4)]);
    expect(ordered[0]?.id).toBe("a");
  });

  it("breaks an equal-distance tie by higher score, then by id", () => {
    const byScore = orderStops([
      point("start", 0, 5),
      point("west-low", -1, 1),
      point("east-high", 1, 2),
    ]);
    expect(byScore.map((p) => p.id)).toEqual([
      "start",
      "east-high",
      "west-low",
    ]);

    const byId = orderStops([
      point("start", 0, 5),
      point("y", -1, 2),
      point("x", 1, 2),
    ]);
    expect(byId.map((p) => p.id)).toEqual(["start", "x", "y"]);
  });

  it("does not mutate its input", () => {
    const input = [point("b", 1, 1), point("a", 0, 5)];
    const copy = [...input];
    orderStops(input);
    expect(input).toEqual(copy);
  });
});

describe("AC 7.3 — leg distances and route minutes", () => {
  it("gives the first stop a 0 km leg and later stops their street distance", () => {
    const legs = legKms([point("a", 0), point("b", 1), point("c", 3)]);
    expect(legs).toHaveLength(3);
    expect(legs[0]).toBe(0);
    expect(legs[1]).toBeCloseTo(ONE_DEGREE_KM * 1.25, 6);
    expect(legs[2]).toBeCloseTo(2 * ONE_DEGREE_KM * 1.25, 6);
  });

  it("dwells 20 minutes per stop", () => {
    expect(DWELL_MINUTES).toBe(20);
    expect(routeMinutes([point("only", 0)], "foot")).toBe(20);
    expect(routeMinutes([], "foot")).toBe(0);
  });

  it("adds travel time over the street distance to the dwell time", () => {
    const stops = [point("a", 0), point("b", 0.01)];
    const km = ONE_DEGREE_KM * 0.01 * 1.25;
    expect(routeMinutes(stops, "foot")).toBeCloseTo(
      (km / 4.8) * 60 + 2 * 20,
      6
    );
    expect(routeMinutes(stops, "bike")).toBeCloseTo((km / 14) * 60 + 2 * 20, 6);
  });
});
