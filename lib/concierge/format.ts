// Display helpers for the concierge step log and itinerary card (Issue #11,
// AC 7.2 / AC 7.4 / AC 7.5). Pure.

/** Design §3: the live tool-call log reveals one step every 650 ms. */
export const STEP_INTERVAL_MS = 650;

/** `47 min`, `1 h`, `1 h 35 min`. */
export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function formatKm(km: number): string {
  return `${km.toFixed(1)} km`;
}

/** `/?route=<id>,<id>…` in stop order, the EXPLORE handoff (AC 7.5). */
export function routeHref(stops: readonly { cafeId: string }[]): string {
  return stops.length > 0
    ? `/?route=${stops.map((s) => s.cafeId).join(",")}`
    : "/";
}
