// Web Mercator ground resolution for 256px tiles (Leaflet's default CRS).
const EQUATOR_M_PER_PX = 156543.03392;

/** The fitted city views sit at zoom 13–15, where 500 m reads well. */
const PREFERRED_M = 500;
const MIN_PX = 24;
const MAX_PX = 180;
const TARGET_PX = 100;
const FALLBACK: Scale = { meters: 500, label: "500 M", widthPx: 96 };

export interface Scale {
  meters: number;
  label: string;
  widthPx: number;
}

export function metersPerPixel(lat: number, zoom: number): number {
  return (EQUATOR_M_PER_PX * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

const labelFor = (m: number) => (m >= 1000 ? `${m / 1000} KM` : `${m} M`);

/**
 * A scale bar that is always true to its label: 500 M while it fits the
 * frame, otherwise the 1 / 2 / 5 step whose bar is nearest 100 px.
 */
export function scaleFor(lat: number, zoom: number): Scale {
  const mpp = metersPerPixel(lat, zoom);
  if (!Number.isFinite(mpp) || mpp <= 0) return FALLBACK;

  const preferredPx = PREFERRED_M / mpp;
  if (preferredPx >= MIN_PX && preferredPx <= MAX_PX)
    return { meters: PREFERRED_M, label: "500 M", widthPx: preferredPx };

  const magnitude = 10 ** Math.floor(Math.log10(mpp * TARGET_PX));
  const steps = [1, 2, 5, 10].map((n) => n * magnitude);
  const meters = steps.reduce((best, m) =>
    Math.abs(m / mpp - TARGET_PX) < Math.abs(best / mpp - TARGET_PX) ? m : best
  );
  return { meters, label: labelFor(meters), widthPx: meters / mpp };
}
