import L from "leaflet";
import { useState } from "react";

// Map pin markup for CityMap (AC 4.6 / AC 5.4). The icon is built once per
// café: stamping flips `data-stamped` on the existing node instead of handing
// Leaflet a new icon (setIcon replaces the DOM element, so the colour would
// snap and keyboard focus would be lost). CSS then eases the pastel in.

const OCTAGON =
  "polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)";

/** Shared by the fill and the badge so they unlock together. */
export const PIN_TRANSITION = "duration-500 ease-in-out";

/**
 * `fill` is the café's skin colour, present even while locked; the
 * `data-stamped` root switches it on. `stamped` only seeds the first paint.
 */
export function pinIconHtml(fill: string, stamped: boolean): string {
  return `<span data-pin data-stamped="${stamped}" class="group/pin" style="position:relative;display:grid;place-items:center;width:22px;height:22px">
      <span class="opacity-0 transition-opacity duration-200 group-data-[highlighted=true]:opacity-100" style="position:absolute;inset:0;clip-path:${OCTAGON};background:#D4A84F"></span>
      <span style="position:relative;display:grid;place-items:center;width:15px;height:15px;clip-path:${OCTAGON};background:#3B2621">
        <span data-pin-fill class="transition-[background-color,filter] ${PIN_TRANSITION} motion-reduce:transition-none bg-lockedBg grayscale-[0.95] group-data-[stamped=true]/pin:bg-(--pin-stamped) group-data-[stamped=true]/pin:grayscale-0" style="width:11px;height:11px;clip-path:${OCTAGON};--pin-stamped:${fill}"></span>
      </span>
      <span data-pin-badge aria-hidden="true" class="opacity-0 scale-50 transition-[opacity,transform] ${PIN_TRANSITION} motion-reduce:transition-none group-data-[stamped=true]/pin:opacity-100 group-data-[stamped=true]/pin:scale-100" style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:9999px;background:#9EB09E;border:1px solid #3B2621;color:#3B2621;font:700 7px/8px sans-serif;text-align:center">✓</span>
    </span>`;
}

/** Updates the stamp state on a mounted marker element in place. */
export function setPinStamped(
  marker: HTMLElement | null | undefined,
  stamped: boolean
): void {
  marker
    ?.querySelector("[data-pin]")
    ?.setAttribute("data-stamped", String(stamped));
}

function buildIcon(fill: string, stamped: boolean): L.DivIcon {
  return L.divIcon({
    className: "group",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: pinIconHtml(fill, stamped),
  });
}

/**
 * One DivIcon per café, seeded with the stamp state at mount so stamped pins
 * don't animate on page load. Rebuilt only if the skin colour changes.
 */
export function usePinIcon(fill: string, stamped: boolean): L.DivIcon {
  const [built, setBuilt] = useState(() => ({
    fill,
    icon: buildIcon(fill, stamped),
  }));
  if (built.fill !== fill) {
    const next = { fill, icon: buildIcon(fill, stamped) };
    setBuilt(next);
    return next.icon;
  }
  return built.icon;
}
