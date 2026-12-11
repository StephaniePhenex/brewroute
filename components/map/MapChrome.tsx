"use client";

import { useRef, useState } from "react";
import { useMap, useMapEvents } from "react-leaflet";
import { scaleFor, type Scale } from "@/components/map/scaleBar";

// Print chrome sits over the map but never takes pointer events, so pins,
// popups, admin click-to-place (AC 2.1) and the concierge route (AC 7.5)
// stay interactive. Bottom offsets clear Leaflet's attribution line.

export function ScaleBar({ meters, label, widthPx }: Scale) {
  const spoken =
    meters >= 1000
      ? `${meters / 1000} kilometre${meters === 1000 ? "" : "s"}`
      : `${meters} metres`;
  return (
    <div
      role="img"
      aria-label={`Scale: ${spoken}`}
      className="pointer-events-none flex flex-col items-start gap-1"
    >
      <span className="rounded-full border border-ink bg-paper px-1.5 font-mono text-[10px] font-bold leading-4 tracking-[0.12em] text-ink">
        {label}
      </span>
      <div
        data-bar
        className="flex h-[6px] overflow-hidden rounded-full border border-ink"
        style={{ width: `${Math.round(widthPx)}px` }}
      >
        <span data-segment className="h-full flex-1 bg-ink" />
        <span data-segment className="h-full flex-1 bg-paper" />
      </div>
    </div>
  );
}

export function CompassRose() {
  return (
    <svg
      role="img"
      aria-label="Compass: north is up"
      viewBox="0 0 44 44"
      width="44"
      height="44"
      className="pointer-events-none"
    >
      <circle
        cx="22"
        cy="22"
        r="20.5"
        fill="#F7F3E8"
        stroke="#3B2621"
        strokeWidth="1.5"
      />
      <circle
        cx="22"
        cy="22"
        r="15"
        fill="none"
        stroke="#3B2621"
        strokeWidth="0.75"
        strokeDasharray="1.5 2"
      />
      <polygon
        points="22,9 26,23 18,23"
        fill="#6B2133"
        stroke="#3B2621"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <polygon
        points="22,37 26,23 18,23"
        fill="#F7F3E8"
        stroke="#3B2621"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle cx="22" cy="23" r="1.6" fill="#3B2621" />
      <text
        x="22"
        y="7.6"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        fontFamily="var(--font-jost), sans-serif"
        fill="#3B2621"
      >
        N
      </text>
    </svg>
  );
}

export function PaperGrain() {
  return (
    <div
      aria-hidden="true"
      data-paper-grain
      className="editorial-grain pointer-events-none absolute inset-0 z-[450]"
    />
  );
}

function useScale(): Scale {
  const map = useMap();
  const [scale, setScale] = useState(() =>
    scaleFor(map.getCenter().lat, map.getZoom())
  );
  // Stable handlers (as in ClickToPlace) so listeners bind once, not per render.
  const handlers = useRef({
    zoomend: () => setScale(scaleFor(map.getCenter().lat, map.getZoom())),
    moveend: () => setScale(scaleFor(map.getCenter().lat, map.getZoom())),
  });
  useMapEvents(handlers.current);
  return scale;
}

/** Scale bar, compass rose and paper grain for a react-leaflet map. */
export function MapChrome() {
  const scale = useScale();
  return (
    <>
      <PaperGrain />
      <div
        data-map-chrome
        className="pointer-events-none absolute inset-0 z-[900]"
      >
        <div className="absolute bottom-[26px] left-[12px]">
          <ScaleBar {...scale} />
        </div>
        {/* Left of the bottom-right zoom control, above the attribution. */}
        <div className="absolute bottom-[26px] right-[54px]">
          <CompassRose />
        </div>
      </div>
    </>
  );
}
