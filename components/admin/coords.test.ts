import { describe, expect, it } from "vitest";
import {
  clickToCoords,
  formatCoord,
  parseCoord,
  roundCoord,
} from "@/components/admin/coords";

describe("roundCoord (AC 2.1)", () => {
  it("rounds to 4 decimal places", () => {
    expect(roundCoord(49.282736)).toBe(49.2827);
    expect(roundCoord(-123.120738)).toBe(-123.1207);
    expect(roundCoord(49.28276)).toBe(49.2828);
  });

  it("leaves shorter values alone", () => {
    expect(roundCoord(49.28)).toBe(49.28);
    expect(roundCoord(0)).toBe(0);
  });

  it("never returns -0", () => {
    expect(Object.is(roundCoord(-0.00001), 0)).toBe(true);
  });
});

describe("clickToCoords (AC 2.1)", () => {
  it("maps a Leaflet click to 4-decimal latitude and longitude", () => {
    expect(clickToCoords({ lat: 49.282736, lng: -123.120738 })).toEqual({
      latitude: 49.2827,
      longitude: -123.1207,
    });
  });

  it("keeps the exact bounds", () => {
    expect(clickToCoords({ lat: 90, lng: 180 })).toEqual({
      latitude: 90,
      longitude: 180,
    });
    expect(clickToCoords({ lat: -90, lng: -180 })).toEqual({
      latitude: -90,
      longitude: -180,
    });
  });

  it("clamps latitude to [-90, 90]", () => {
    expect(clickToCoords({ lat: 91.5, lng: 0 }).latitude).toBe(90);
    expect(clickToCoords({ lat: -95, lng: 0 }).latitude).toBe(-90);
  });

  it("wraps longitudes from a wrapped world back into [-180, 180]", () => {
    expect(clickToCoords({ lat: 0, lng: 190.1234 }).longitude).toBe(-169.8766);
    expect(clickToCoords({ lat: 0, lng: -236.8793 }).longitude).toBe(123.1207);
    expect(clickToCoords({ lat: 0, lng: 360 }).longitude).toBe(0);
  });
});

describe("formatCoord", () => {
  it("always shows 4 decimals", () => {
    expect(formatCoord(49.28)).toBe("49.2800");
    expect(formatCoord(-123.1207)).toBe("-123.1207");
    expect(formatCoord(0)).toBe("0.0000");
  });
});

describe("parseCoord (AC 2.2)", () => {
  it("accepts numbers in range, including the bounds", () => {
    expect(parseCoord("49.2827", "latitude")).toBe(49.2827);
    expect(parseCoord(" -123.1207 ", "longitude")).toBe(-123.1207);
    expect(parseCoord("90", "latitude")).toBe(90);
    expect(parseCoord("-90", "latitude")).toBe(-90);
    expect(parseCoord("180", "longitude")).toBe(180);
    expect(parseCoord("-180", "longitude")).toBe(-180);
  });

  it("rejects values just outside the range", () => {
    expect(parseCoord("90.0001", "latitude")).toBeNull();
    expect(parseCoord("-90.0001", "latitude")).toBeNull();
    expect(parseCoord("180.0001", "longitude")).toBeNull();
    expect(parseCoord("-180.0001", "longitude")).toBeNull();
  });

  it("rejects text that isn't a finite number", () => {
    for (const text of ["", "  ", "abc", "49,28", "NaN", "Infinity", "1e400"]) {
      expect(parseCoord(text, "latitude")).toBeNull();
    }
  });
});
