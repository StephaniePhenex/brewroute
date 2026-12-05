// Route geometry for the concierge (Issue #11, AC 7.2 / AC 7.3). Pure: no
// I/O. Distances are Haversine × 1.25 to approximate streets; time is that
// distance at walking or biking speed plus a fixed dwell at each stop.
import type { LatLng } from "@/lib/types/explore";

export type TravelMode = "foot" | "bike";

export const EARTH_RADIUS_KM = 6371;
export const STREET_FACTOR = 1.25;
export const SPEED_KMH: Readonly<Record<TravelMode, number>> = {
  foot: 4.8,
  bike: 14,
};
export const DWELL_MINUTES = 20;

/** Anything with coordinates and a concierge score. */
export interface RoutePoint {
  id: string;
  latitude: number;
  longitude: number;
  score: number;
}

// Two legs closer than this (1 mm) count as equally near.
const DISTANCE_EPSILON_KM = 1e-6;

const toRadians = (deg: number): number => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) *
      Math.cos(toRadians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Haversine × 1.25, the street-distance estimate. */
export function streetKm(a: LatLng, b: LatLng): number {
  return haversineKm(a, b) * STREET_FACTOR;
}

export function travelMinutes(km: number, mode: TravelMode): number {
  return (km / SPEED_KMH[mode]) * 60;
}

const latLng = (p: RoutePoint): LatLng => ({
  lat: p.latitude,
  lng: p.longitude,
});

/** Higher score first, then id, so every order is deterministic. */
export function byScoreThenId(a: RoutePoint, b: RoutePoint): number {
  return b.score - a.score || Number(a.id > b.id) - Number(a.id < b.id);
}

/**
 * Nearest-neighbour order. Starts at the highest score (ties by id), then
 * repeatedly visits the closest unvisited stop; an equal-distance tie goes to
 * the higher score, then the lower id. Does not mutate `points`.
 */
export function orderStops<T extends RoutePoint>(points: readonly T[]): T[] {
  const remaining = [...points].sort(byScoreThenId);
  const first = remaining.shift();
  if (!first) return [];

  const ordered = [first];
  let current = first;
  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestKm = Infinity;
    remaining.forEach((candidate, index) => {
      const km = haversineKm(latLng(current), latLng(candidate));
      // `remaining` is sorted by score then id, so on a tie the earlier wins.
      if (km < bestKm - DISTANCE_EPSILON_KM) {
        bestKm = km;
        bestIndex = index;
      }
    });
    current = remaining.splice(bestIndex, 1)[0] as T;
    ordered.push(current);
  }
  return ordered;
}

/** Street km into each stop, in the given order; the first leg is 0. */
export function legKms(points: readonly RoutePoint[]): number[] {
  return points.map((point, index) => {
    const previous = points[index - 1];
    return previous ? streetKm(latLng(previous), latLng(point)) : 0;
  });
}

/** Travel over the legs, in the given order, plus 20 minutes per stop. */
export function routeMinutes(
  points: readonly RoutePoint[],
  mode: TravelMode
): number {
  const km = legKms(points).reduce((sum, leg) => sum + leg, 0);
  return travelMinutes(km, mode) + DWELL_MINUTES * points.length;
}
