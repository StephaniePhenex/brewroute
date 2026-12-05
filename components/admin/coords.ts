// Organizer map coordinates (Issue #9, AC 2.1). A click fills Latitude and
// Longitude to 4 decimal places; Leaflet reports longitudes past ±180 when
// the world wraps, so they are normalised before they reach the form.

export const COORD_DECIMALS = 4;

export type CoordAxis = "latitude" | "longitude";

export interface Coords {
  latitude: number;
  longitude: number;
}

/** Rounds to 4 decimal places, never returning `-0`. */
export function roundCoord(value: number): number {
  void value;
  throw new Error("roundCoord: not implemented");
}

/** A Leaflet click (`{ lat, lng }`) as in-range, 4-decimal form values. */
export function clickToCoords(latlng: { lat: number; lng: number }): Coords {
  void latlng;
  throw new Error("clickToCoords: not implemented");
}

/** Form display: always 4 decimals, e.g. `"49.2800"`. */
export function formatCoord(value: number): string {
  void value;
  throw new Error("formatCoord: not implemented");
}

/** A typed coordinate, or null when it isn't a number in range. */
export function parseCoord(text: string, axis: CoordAxis): number | null {
  void [text, axis];
  throw new Error("parseCoord: not implemented");
}
