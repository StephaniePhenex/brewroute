import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EDITORIAL,
  RASTER_FALLBACK_CLASS,
  applyEditorialStyle,
  editorialPaint,
  hasWebGL,
  rasterTileUrl,
  resetWebGLProbe,
  vectorStyleUrl,
  withCartoKey,
  type StyleLayerLike,
} from "@/components/map/editorialStyle";

const layer = (
  id: string,
  type: string,
  sourceLayer?: string
): StyleLayerLike => ({ id, type, "source-layer": sourceLayer });

const patch = (l: StyleLayerLike) =>
  Object.fromEntries(editorialPaint(l).map(([p, v]) => [p, v]));

describe("CARTO URLs", () => {
  it("points the vector style at voyager-gl-style, with the key when set", () => {
    expect(vectorStyleUrl(undefined)).toBe(
      "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
    );
    expect(vectorStyleUrl("a b&c")).toBe(
      "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?key=a%20b%26c"
    );
  });

  it("points the raster fallback at rastertiles/voyager, with the key when set", () => {
    expect(rasterTileUrl(undefined)).toBe(
      "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
    );
    expect(rasterTileUrl("k 1")).toBe(
      "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=k%201"
    );
  });

  it("adds the key only to CARTO hosts", () => {
    expect(
      withCartoKey("https://tiles.basemaps.cartocdn.com/v/1/2/3.mvt", "k")
    ).toBe("https://tiles.basemaps.cartocdn.com/v/1/2/3.mvt?key=k");
    expect(
      withCartoKey("https://tiles.basemaps.cartocdn.com/a.pbf?x=1", "k")
    ).toBe("https://tiles.basemaps.cartocdn.com/a.pbf?x=1&key=k");
    expect(withCartoKey("https://example.com/a.pbf", "k")).toBe(
      "https://example.com/a.pbf"
    );
    expect(withCartoKey("https://evilcartocdn.com/a", "k")).toBe(
      "https://evilcartocdn.com/a"
    );
    expect(withCartoKey("https://basemaps.cartocdn.com/a", undefined)).toBe(
      "https://basemaps.cartocdn.com/a"
    );
    expect(withCartoKey("not a url", "k")).toBe("not a url");
  });
});

describe("hasWebGL", () => {
  beforeEach(() => resetWebGLProbe());

  it("is false in jsdom, which has no WebGL", () => {
    expect(hasWebGL()).toBe(false);
  });

  it("is true when a canvas hands back a webgl context", () => {
    vi.stubGlobal("WebGLRenderingContext", function WebGLRenderingContext() {});
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({} as unknown as RenderingContext);
    expect(hasWebGL()).toBe(true);
    spy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("is false when context creation throws", () => {
    vi.stubGlobal("WebGLRenderingContext", function WebGLRenderingContext() {});
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    expect(hasWebGL()).toBe(false);
    spy.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe("hasWebGL probe reuse", () => {
  beforeEach(() => resetWebGLProbe());

  it("probes once, then releases the probe context", () => {
    vi.stubGlobal("WebGLRenderingContext", function WebGLRenderingContext() {});
    const loseContext = vi.fn();
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        getExtension: (name: string) =>
          name === "WEBGL_lose_context" ? { loseContext } : null,
      } as unknown as RenderingContext);
    expect(hasWebGL()).toBe(true);
    expect(hasWebGL()).toBe(true);
    expect(hasWebGL()).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(loseContext).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe("editorialPaint (Design.md tokens)", () => {
  it("paints the background and road surfaces warm paper", () => {
    expect(patch(layer("background", "background"))).toEqual({
      "background-color": EDITORIAL.ground,
    });
    expect(patch(layer("road_minor_fill", "line", "roads"))).toMatchObject({
      "line-color": EDITORIAL.ground,
    });
  });

  it("casts roads with a subtle ink casing", () => {
    expect(patch(layer("road_minor_case", "line", "roads"))).toMatchObject({
      "line-color": EDITORIAL.ink,
    });
  });

  it("paints only street layers paper with ink casing", () => {
    for (const id of [
      "road_service_fill",
      "road_sec_fill_noramp",
      "tunnel_minor_fill",
      "bridge_mot_fill",
    ]) {
      expect(patch(layer(id, "line", "roads"))).toEqual({
        "line-color": EDITORIAL.ground,
      });
    }
    for (const id of [
      "tunnel_trunk_case",
      "bridge_pri_case",
      "road_mot_case_ramp",
    ]) {
      expect(patch(layer(id, "line", "roads"))).toEqual({
        "line-color": EDITORIAL.ink,
      });
    }
  });

  it("keeps rail lines visible as solid ink under a paper dash", () => {
    for (const id of ["rail", "tunnel_rail"]) {
      expect(patch(layer(id, "line", "roads"))).toEqual({
        "line-color": EDITORIAL.ink,
      });
    }
    for (const id of ["rail_dash", "tunnel_rail_dash"]) {
      expect(patch(layer(id, "line", "roads"))).toEqual({
        "line-color": EDITORIAL.ground,
        "line-dasharray": [3, 3],
      });
    }
  });

  it("keeps footpaths and runways visible in ink, never paper", () => {
    for (const id of [
      "road_path",
      "tunnel_path",
      "bridge_path",
      "road_path_areas",
      "aeroway-runway",
      "aeroway-taxiway",
    ]) {
      expect(patch(layer(id, "line", "roads"))).toEqual({
        "line-color": EDITORIAL.ink,
      });
    }
  });

  it("leaves other lines in the roads layer alone", () => {
    expect(editorialPaint(layer("ferry", "line", "roads"))).toEqual([]);
  });

  it("fills landuse and buildings parchment with 1px ink outlines", () => {
    for (const l of [
      layer("landuse_residential", "fill", "landuse"),
      layer("building", "fill", "buildings"),
      layer("building-top", "fill", "buildings"),
    ]) {
      expect(patch(l)).toMatchObject({
        "fill-color": EDITORIAL.block,
        "fill-outline-color": EDITORIAL.ink,
      });
    }
  });

  it("paints water muted blue with a shoreline stroke, waterways blue", () => {
    expect(patch(layer("water", "fill", "water"))).toMatchObject({
      "fill-color": EDITORIAL.water,
      "fill-outline-color": EDITORIAL.shore,
    });
    expect(patch(layer("waterway", "line", "water"))).toMatchObject({
      "line-color": EDITORIAL.water,
    });
  });

  it("paints parks and landcover sage", () => {
    for (const id of [
      "park_national_park",
      "park_nature_reserve",
      "landcover",
    ]) {
      expect(patch(layer(id, "fill", "landuse"))).toMatchObject({
        "fill-color": EDITORIAL.park,
      });
    }
  });

  it("restyles labels in muted ink on a paper halo", () => {
    expect(patch(layer("roadname_minor", "symbol", "roads"))).toEqual({
      "text-color": EDITORIAL.label,
      "text-halo-color": EDITORIAL.ground,
    });
  });

  it("only emits properties that are valid for the layer type", () => {
    expect(patch(layer("road_minor_fill", "line", "roads"))).not.toHaveProperty(
      "fill-color"
    );
    expect(patch(layer("water", "fill", "water"))).not.toHaveProperty(
      "line-color"
    );
  });

  it("leaves unknown layers alone", () => {
    expect(editorialPaint(layer("hillshade", "hillshade", "x"))).toEqual([]);
  });

  it("uses the Design.md palette", () => {
    expect(EDITORIAL).toMatchObject({
      ground: "#F7F3E8",
      block: "#E6DCC5",
      ink: "#6E5D56",
      water: "#BCCAD6",
      shore: "#2C1A1D",
      park: "#C4CEB8",
    });
  });
});

describe("applyEditorialStyle", () => {
  function fakeMap(layers: StyleLayerLike[]) {
    return {
      getStyle: () => ({ layers }),
      setPaintProperty: vi.fn(),
    };
  }

  it("sets every patched paint property on the map", () => {
    const map = fakeMap([
      layer("background", "background"),
      layer("water", "fill", "water"),
      layer("hillshade", "hillshade", "x"),
    ]);
    applyEditorialStyle(map);
    expect(map.setPaintProperty).toHaveBeenCalledWith(
      "background",
      "background-color",
      EDITORIAL.ground
    );
    expect(map.setPaintProperty).toHaveBeenCalledWith(
      "water",
      "fill-color",
      EDITORIAL.water
    );
    expect(
      map.setPaintProperty.mock.calls.some(([id]) => id === "hillshade")
    ).toBe(false);
  });

  it("keeps going when one layer rejects a property", () => {
    const map = fakeMap([
      layer("water", "fill", "water"),
      layer("background", "background"),
    ]);
    map.setPaintProperty.mockImplementationOnce(() => {
      throw new Error("bad property");
    });
    expect(() => applyEditorialStyle(map)).not.toThrow();
    expect(map.setPaintProperty).toHaveBeenCalledWith(
      "background",
      "background-color",
      EDITORIAL.ground
    );
  });

  it("does nothing without a loaded style", () => {
    const map = { getStyle: () => undefined, setPaintProperty: vi.fn() };
    expect(() => applyEditorialStyle(map)).not.toThrow();
    expect(map.setPaintProperty).not.toHaveBeenCalled();
  });
});

describe("raster fallback class", () => {
  it("is a stable class for the sepia styling", () => {
    expect(RASTER_FALLBACK_CLASS).toBe("editorial-raster");
  });
});
