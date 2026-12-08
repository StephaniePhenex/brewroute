// The concierge → EXPLORE handoff (Issue #11, AC 7.5). The itinerary card
// links to `/?route=<id>,<id>,…`; EXPLORE turns that into the Sprint 1
// RouteOverlay. Only ids are passed, never coordinates: positions always come
// from the live cafés the page already loaded, so a crafted URL can at most
// draw a line between real stops. Pure.
import type { Cafe, RouteOverlay } from "@/lib/types/explore";
import { MAX_CANDIDATES } from "./scoring";

/** A route never has more stops than the concierge keeps. */
export const MAX_ROUTE_STOPS = MAX_CANDIDATES;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Café ids from `?route=`, in route order and lower-cased, or null when the
 * param is missing, repeated, has any non-uuid entry, repeats a stop, or has
 * more than 4 stops.
 */
export function parseRouteParam(
  value: string | string[] | undefined
): string[] | null {
  if (typeof value !== "string" || value === "") return null;
  const ids = value.split(",");
  if (ids.length > MAX_ROUTE_STOPS || !ids.every((id) => GUID.test(id))) {
    return null;
  }
  const lower = ids.map((id) => id.toLowerCase());
  return new Set(lower).size === lower.length ? lower : null;
}

/**
 * The overlay for those ids among live cafés: points in route order, stop 1
 * highlighted. Ids retired or unknown since planning are skipped; undefined
 * when none is live.
 */
export function routeOverlayFor(
  ids: readonly string[] | null,
  cafes: readonly Cafe[]
): RouteOverlay | undefined {
  if (!ids) return undefined;
  const live = new Map(
    cafes.filter((c) => c.deletedAt === null).map((c) => [c.id, c])
  );
  const stops = ids.flatMap((id) => live.get(id) ?? []);
  const first = stops[0];
  if (!first) return undefined;
  return {
    points: stops.map((c) => ({ lat: c.latitude, lng: c.longitude })),
    highlightCafeId: first.id,
  };
}
