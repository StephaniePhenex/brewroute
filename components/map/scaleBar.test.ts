import { describe, expect, it } from "vitest";
import { metersPerPixel, scaleFor } from "@/components/map/scaleBar";

describe("metersPerPixel", () => {
  it("is ~156543 m/px at zoom 0 on the equator", () => {
    expect(metersPerPixel(0, 0)).toBeCloseTo(156543.03, 1);
  });

  it("halves per zoom level and shrinks with latitude", () => {
    expect(metersPerPixel(0, 1)).toBeCloseTo(metersPerPixel(0, 0) / 2, 5);
    expect(metersPerPixel(49.28, 15)).toBeLessThan(metersPerPixel(0, 15));
  });
});

describe("scaleFor", () => {
  it("draws 500 M at true length for Vancouver city zooms", () => {
    // 500 m / (156543.03 * cos(49.2827°) / 2^15 m/px) ≈ 160 px.
    const z15 = scaleFor(49.2827, 15);
    expect(z15.meters).toBe(500);
    expect(z15.label).toBe("500 M");
    expect(z15.widthPx).toBeCloseTo(160.4, 0);
    expect(scaleFor(49.2827, 14)).toMatchObject({
      meters: 500,
      label: "500 M",
    });
    expect(scaleFor(49.2827, 13).meters).toBe(500);
  });

  it("keeps the bar true to the label when 500 m no longer fits", () => {
    const z16 = scaleFor(49.2827, 16);
    expect(z16.meters).toBe(200);
    expect(z16.label).toBe("200 M");
    expect(z16.widthPx).toBeCloseTo(200 / metersPerPixel(49.2827, 16), 5);

    const z10 = scaleFor(49.2827, 10);
    expect(z10.label).toMatch(/ KM$/);
    expect(z10.widthPx).toBeCloseTo(
      z10.meters / metersPerPixel(49.2827, 10),
      5
    );
  });

  it("always picks a 1 / 2 / 5 step that fits the frame", () => {
    for (let zoom = 0; zoom <= 22; zoom++) {
      const { meters, widthPx } = scaleFor(49.28, zoom);
      const mantissa = meters / 10 ** Math.floor(Math.log10(meters));
      expect([1, 2, 5]).toContain(Math.round(mantissa));
      expect(widthPx).toBeGreaterThanOrEqual(24);
      expect(widthPx).toBeLessThanOrEqual(180);
    }
  });

  it("falls back to a fixed 500 M bar for non-finite input", () => {
    expect(scaleFor(Number.NaN, 15)).toEqual({
      meters: 500,
      label: "500 M",
      widthPx: 96,
    });
    expect(scaleFor(49, Number.POSITIVE_INFINITY).widthPx).toBe(96);
  });
});
