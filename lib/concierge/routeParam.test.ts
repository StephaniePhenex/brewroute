// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Cafe } from "@/lib/types/explore";
import {
  MAX_ROUTE_STOPS,
  parseRouteParam,
  routeOverlayFor,
} from "./routeParam";

const A = "11111111-2222-4333-8444-555555555555";
const B = "66666666-2222-4333-8444-555555555555";
const C = "77777777-2222-4333-8444-555555555555";
const D = "88888888-2222-4333-8444-555555555555";
const E = "99999999-2222-4333-8444-555555555555";

function cafe(
  id: string,
  lat: number,
  lng: number,
  deletedAt: string | null = null
): Cafe {
  return {
    id,
    seasonId: "s1",
    name: id,
    address: "1 Main St",
    latitude: lat,
    longitude: lng,
    tags: ["Jazz"],
    sortOrder: 0,
    deletedAt,
  };
}

describe("AC 7.5 — parseRouteParam(?route=)", () => {
  it("reads comma-separated café ids in route order", () => {
    expect(parseRouteParam(`${B},${A},${C}`)).toEqual([B, A, C]);
  });

  it("accepts upper-case ids and lower-cases them", () => {
    expect(parseRouteParam(A.toUpperCase())).toEqual([A]);
  });

  it("ignores a missing, empty or repeated param", () => {
    expect(parseRouteParam(undefined)).toBeNull();
    expect(parseRouteParam("")).toBeNull();
    expect(parseRouteParam([A, B])).toBeNull();
  });

  it("rejects the whole param if any id is not a uuid", () => {
    expect(parseRouteParam(`${A},not-a-uuid`)).toBeNull();
    expect(parseRouteParam(`${A},,${B}`)).toBeNull();
    expect(parseRouteParam(`${A},<script>`)).toBeNull();
    expect(parseRouteParam(`${A}, ${B}`)).toBeNull();
  });

  it(`rejects more than ${MAX_ROUTE_STOPS} stops or a repeated stop`, () => {
    expect(MAX_ROUTE_STOPS).toBe(4);
    expect(parseRouteParam([A, B, C, D].join(","))).toHaveLength(4);
    expect(parseRouteParam([A, B, C, D, E].join(","))).toBeNull();
    expect(parseRouteParam(`${A},${B},${A}`)).toBeNull();
  });
});

describe("AC 7.5 — routeOverlayFor(ids, cafés)", () => {
  const cafes = [
    cafe(A, 49.1, -123.1),
    cafe(B, 49.2, -123.2),
    cafe(C, 49.3, -123.3),
  ];

  it("plots the live cafés in route order and highlights stop 1", () => {
    expect(routeOverlayFor([C, A, B], cafes)).toEqual({
      points: [
        { lat: 49.3, lng: -123.3 },
        { lat: 49.1, lng: -123.1 },
        { lat: 49.2, lng: -123.2 },
      ],
      highlightCafeId: C,
    });
  });

  it("skips ids that are unknown or retired since the route was planned", () => {
    const withRetired = [
      ...cafes,
      cafe(D, 49.4, -123.4, "2026-12-01T00:00:00Z"),
    ];
    expect(routeOverlayFor([D, E, B, A], withRetired)).toEqual({
      points: [
        { lat: 49.2, lng: -123.2 },
        { lat: 49.1, lng: -123.1 },
      ],
      highlightCafeId: B,
    });
  });

  it("returns no overlay when nothing in the route is live", () => {
    expect(routeOverlayFor([E], cafes)).toBeUndefined();
    expect(routeOverlayFor(null, cafes)).toBeUndefined();
  });
});
