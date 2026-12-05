"use client";

import "leaflet/dist/leaflet.css";
import type L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import {
  CircleMarker,
  MapContainer,
  Marker,
  TileLayer,
  ZoomControl,
  useMapEvents,
} from "react-leaflet";
import type { Coords } from "@/components/admin/coords";
import { initialMapView } from "@/components/map/mapView";
import { usePinIcon } from "@/components/map/pinIcon";
import { STORE_SKINS } from "@/components/storefront";
import { skinIndex } from "@/lib/exploreUtils";
import type { Cafe } from "@/lib/types/explore";

// Same CARTO Positron tiles and sepia treatment as CityMap.
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAPS_KEY;
const TILE_URL = `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png${
  CARTO_KEY ? `?key=${encodeURIComponent(CARTO_KEY)}` : ""
}`;
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

export interface AdminMapPin {
  cafe: Cafe;
  /** Position in the live stop order (drives the 4-skin colour). */
  index: number;
}

export interface AdminMapProps {
  /** Live cafés of the managed season, in stop order. */
  pins: AdminMapPin[];
  selectedCafeId: string | null;
  /** The last map click, drawn as a dashed draft marker (AC 2.1). */
  draft: Coords | null;
  /** Raw Leaflet click; the parent rounds it with clickToCoords. */
  onMapClick: (latlng: { lat: number; lng: number }) => void;
  onSelectCafe: (cafeId: string) => void;
}

function ClickToPlace({ onMapClick }: Pick<AdminMapProps, "onMapClick">) {
  const handler = useRef(onMapClick);
  handler.current = onMapClick;
  useMapEvents({
    click: (e) => handler.current({ lat: e.latlng.lat, lng: e.latlng.lng }),
  });
  return null;
}

interface AdminPinProps {
  pin: AdminMapPin;
  selected: boolean;
  onSelect: (cafeId: string) => void;
}

function AdminPin({ pin, selected, onSelect }: AdminPinProps) {
  const { cafe, index } = pin;
  const markerRef = useRef<L.Marker>(null);
  const handler = useRef(onSelect);
  handler.current = onSelect;
  // Organizers see every café in full colour.
  const icon = usePinIcon(STORE_SKINS[skinIndex(index)].wall, true);

  // Leaflet marks keyboard markers focusable; add a label and Enter/Space.
  useEffect(() => {
    const el = markerRef.current?.getElement();
    if (!el) return;
    el.setAttribute("aria-label", `Edit ${cafe.name}`);
    const keydown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      handler.current(cafe.id);
    };
    el.addEventListener("keydown", keydown);
    return () => el.removeEventListener("keydown", keydown);
  }, [cafe.id, cafe.name, icon]);

  useEffect(() => {
    markerRef.current
      ?.getElement()
      ?.setAttribute("data-highlighted", String(selected));
    markerRef.current?.setZIndexOffset(selected ? 1000 : 0);
  }, [selected, icon]);

  const eventHandlers = useMemo<L.LeafletEventHandlerFnMap>(
    () => ({ click: () => handler.current(cafe.id) }),
    [cafe.id]
  );

  return (
    <Marker
      ref={markerRef}
      position={[cafe.latitude, cafe.longitude]}
      icon={icon}
      keyboard
      title={cafe.name}
      eventHandlers={eventHandlers}
    />
  );
}

/** Organizer map: click to place a café, click a pin to edit it (AC 2.1). */
export function AdminMap({
  pins,
  selectedCafeId,
  draft,
  onMapClick,
  onSelectCafe,
}: AdminMapProps) {
  // Fit once to the season's pins; edits should not jump the map.
  const initialView = useRef(initialMapView(pins)).current;

  return (
    <div className="relative isolate h-full overflow-hidden rounded-card border-2 border-ink shadow-hard [&_.leaflet-container]:cursor-crosshair [&_.leaflet-tile-pane]:[filter:sepia(0.35)_saturate(0.85)_brightness(1.02)]">
      <MapContainer
        {...(initialView.kind === "bounds"
          ? { bounds: initialView.bounds, boundsOptions: { padding: [40, 40] } }
          : { center: initialView.center, zoom: initialView.zoom })}
        zoomControl={false}
        scrollWheelZoom={false}
        className="h-full w-full"
        style={{ background: "#E6DCC5" }}
      >
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} subdomains="abcd" />
        <ZoomControl position="bottomright" />
        <ClickToPlace onMapClick={onMapClick} />
        {pins.map((pin) => (
          <AdminPin
            key={pin.cafe.id}
            pin={pin}
            selected={pin.cafe.id === selectedCafeId}
            onSelect={onSelectCafe}
          />
        ))}
        {draft && (
          <CircleMarker
            center={[draft.latitude, draft.longitude]}
            radius={11}
            pathOptions={{
              color: "#3B2621",
              weight: 2,
              dashArray: "4 3",
              fillColor: "#D4A84F",
              fillOpacity: 0.35,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
