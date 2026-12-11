// Ligne Claire basemap: CARTO voyager vector tiles repainted to Design.md
// tokens, with a sepia voyager raster fallback when WebGL is unavailable.

/** Design.md editorial map palette. */
export const EDITORIAL = {
  ground: "#F7F3E8", // paper ground and road surfaces
  block: "#E6DCC5", // city blocks and buildings
  ink: "#6E5D56", // 1px block outlines and road casing
  water: "#BCCAD6",
  shore: "#2C1A1D",
  park: "#C4CEB8",
  label: "#6E5D56",
} as const;

/** Class on the raster fallback layer; editorialMap.css adds the sepia. */
export const RASTER_FALLBACK_CLASS = "editorial-raster";

const VECTOR_STYLE =
  "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const RASTER_TILES =
  "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

const keyParam = (key: string | undefined) =>
  key ? `?key=${encodeURIComponent(key)}` : "";

export const vectorStyleUrl = (key: string | undefined) =>
  `${VECTOR_STYLE}${keyParam(key)}`;

export const rasterTileUrl = (key: string | undefined) =>
  `${RASTER_TILES}${keyParam(key)}`;

/**
 * The style JSON points at CARTO tile, sprite and glyph hosts that also need
 * the key. Only `cartocdn.com` hosts get it, so it never leaks elsewhere.
 */
export function withCartoKey(url: string, key: string | undefined): string {
  if (!key) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  const host = parsed.hostname;
  if (host !== "cartocdn.com" && !host.endsWith(".cartocdn.com")) return url;
  parsed.searchParams.set("key", key);
  return parsed.href;
}

let webGLSupported: boolean | undefined;

/**
 * MapLibre needs WebGL; jsdom and some older browsers have none. Probed once
 * per page: browsers cap live WebGL contexts (~16), so the probe context is
 * released and every later mount (and StrictMode's double render) reuses it.
 */
export function hasWebGL(): boolean {
  webGLSupported ??= probeWebGL();
  return webGLSupported;
}

/** Test hook: forget the cached probe result. */
export function resetWebGLProbe(): void {
  webGLSupported = undefined;
}

function probeWebGL(): boolean {
  if (typeof WebGLRenderingContext === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    gl.getExtension?.("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export interface StyleLayerLike {
  id: string;
  type: string;
  "source-layer"?: string;
}

type PaintValue = string | number[];
type PaintPatch = Array<[property: string, value: PaintValue]>;

const isWater = (l: StyleLayerLike) =>
  l["source-layer"] === "water" || /^water/.test(l.id);
const isPark = (l: StyleLayerLike) => /^(park|landcover)/.test(l.id);
// Voyager puts every transport line in source-layer "roads", so match by id:
// only motor/street roads get the paper fill + ink casing. Rail, paths and
// runways have no casing and would vanish if painted paper on paper.
const isStreet = (l: StyleLayerLike) =>
  /^(road|tunnel|bridge)_(service|minor|sec|pri|trunk|mot)_/.test(l.id);
const isRail = (l: StyleLayerLike) => /^(tunnel_)?rail$/.test(l.id);
const isRailDash = (l: StyleLayerLike) => /^(tunnel_)?rail_dash$/.test(l.id);
const isPathOrRunway = (l: StyleLayerLike) =>
  /(^|_)path(_|$)/.test(l.id) || /^aeroway-(runway|taxiway)$/.test(l.id);

/** Paper dashes over a solid ink rail line: the classic railway hatching. */
const RAIL_DASH = [3, 3];

/** Paint properties that repaint one voyager layer to the palette. */
export function editorialPaint(layer: StyleLayerLike): PaintPatch {
  switch (layer.type) {
    case "background":
      return [["background-color", EDITORIAL.ground]];
    case "symbol":
      return [
        ["text-color", EDITORIAL.label],
        ["text-halo-color", EDITORIAL.ground],
      ];
    case "line":
      if (isWater(layer)) return [["line-color", EDITORIAL.water]];
      if (isStreet(layer))
        return [
          [
            "line-color",
            /_case/.test(layer.id) ? EDITORIAL.ink : EDITORIAL.ground,
          ],
        ];
      if (isRailDash(layer))
        return [
          ["line-color", EDITORIAL.ground],
          ["line-dasharray", RAIL_DASH],
        ];
      if (isRail(layer) || isPathOrRunway(layer))
        return [["line-color", EDITORIAL.ink]];
      return [];
    case "fill":
      if (isWater(layer))
        return [
          ["fill-color", EDITORIAL.water],
          ["fill-outline-color", EDITORIAL.shore],
        ];
      if (isPark(layer)) return [["fill-color", EDITORIAL.park]];
      if (/^(landuse|building)/.test(layer.id))
        return [
          ["fill-color", EDITORIAL.block],
          ["fill-outline-color", EDITORIAL.ink],
        ];
      return [];
    default:
      return [];
  }
}

export interface PaintableMap {
  getStyle(): { layers?: StyleLayerLike[] } | undefined;
  setPaintProperty(layerId: string, property: string, value: PaintValue): void;
}

/** Repaints every known layer; runs on each `style.load`. */
export function applyEditorialStyle(map: PaintableMap): void {
  for (const layer of map.getStyle()?.layers ?? []) {
    for (const [property, value] of editorialPaint(layer)) {
      try {
        map.setPaintProperty(layer.id, property, value);
      } catch {
        // A style revision may drop or retype a layer; keep painting the rest.
      }
    }
  }
}
