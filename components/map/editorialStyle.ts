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

/** MapLibre needs WebGL; jsdom and some older browsers have none. */
export function hasWebGL(): boolean {
  if (typeof WebGLRenderingContext === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export interface StyleLayerLike {
  id: string;
  type: string;
  "source-layer"?: string;
}

type PaintPatch = Array<[property: string, value: string]>;

const isWater = (l: StyleLayerLike) =>
  l["source-layer"] === "water" || /^water/.test(l.id);
const isPark = (l: StyleLayerLike) => /^(park|landcover)/.test(l.id);
const isRoad = (l: StyleLayerLike) =>
  l["source-layer"] === "transportation" ||
  l["source-layer"] === "roads" ||
  /^(road|tunnel|bridge)_/.test(l.id);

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
      if (isRoad(layer))
        return [
          [
            "line-color",
            /case/.test(layer.id) ? EDITORIAL.ink : EDITORIAL.ground,
          ],
        ];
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
  setPaintProperty(layerId: string, property: string, value: string): void;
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
