"use client";

import type { Coords } from "@/components/admin/coords";
import type { Cafe } from "@/lib/types/explore";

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

/** Organizer map: click to place a café, click a pin to edit it (AC 2.1). */
export function AdminMap(props: AdminMapProps) {
  void props;
  return null;
}
