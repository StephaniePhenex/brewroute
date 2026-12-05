// Organizer map coordinates (Issue #9, AC 2.1). A click fills Latitude and
// Longitude to 4 decimal places; Leaflet reports longitudes past ±180 when
// the world wraps, so they are normalised before they reach the form.

export const COORD_DECIMALS = 4;

export type CoordAxis = "latitude" | "longitude";

export interface Coords {
  latitude: number;
  longitude: number;
}

const LIMIT: Record<CoordAxis, number> = { latitude: 90, longitude: 180 };

/** Rounds to 4 decimal places, never returning `-0`. */
export function roundCoord(value: number): number {
  const rounded = Number(value.toFixed(COORD_DECIMALS));
  return rounded === 0 ? 0 : rounded;
}

/** Wraps any longitude into [-180, 180], keeping +180 itself. */
function wrapLongitude(lng: number): number {
  if (lng >= -180 && lng <= 180) return lng;
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/** A Leaflet click (`{ lat, lng }`) as in-range, 4-decimal form values. */
export function clickToCoords(latlng: { lat: number; lng: number }): Coords {
  return {
    latitude: roundCoord(Math.min(90, Math.max(-90, latlng.lat))),
    longitude: roundCoord(wrapLongitude(latlng.lng)),
  };
}

/** Form display: always 4 decimals, e.g. `"49.2800"`. */
export function formatCoord(value: number): string {
  return roundCoord(value).toFixed(COORD_DECIMALS);
}

/** A typed coordinate, or null when it isn't a number in range. */
export function parseCoord(text: string, axis: CoordAxis): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || Math.abs(value) > LIMIT[axis]) return null;
  return value;
}
