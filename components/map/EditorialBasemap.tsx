"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import "@/components/map/editorialMap.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";
import {
  RASTER_FALLBACK_CLASS,
  applyEditorialStyle,
  hasWebGL,
  rasterTileUrl,
  vectorStyleUrl,
  withCartoKey,
} from "@/components/map/editorialStyle";
import { loadMaplibreGL } from "@/components/map/loadMaplibre";

// CARTO basemaps require a free key outside the CARTO platform (since Sept
// 2026); without one tiles render an "API KEY REQUIRED" watermark. The key is
// sent from the browser, so it is a public NEXT_PUBLIC_ value, not a secret.
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAPS_KEY;
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

function VectorBasemap({ onFail }: { onFail: () => void }) {
  const map = useMap();

  useEffect(() => {
    let cancelled = false;
    let layer: L.MaplibreGL | undefined;

    loadMaplibreGL()
      .then((maplibreGL) => {
        if (cancelled) return;
        layer = maplibreGL({
          style: vectorStyleUrl(CARTO_KEY),
          transformRequest: (url) => ({ url: withCartoKey(url, CARTO_KEY) }),
        });
        L.setOptions(layer, { attribution: ATTRIBUTION });
        layer.addTo(map);
        const gl = layer.getMaplibreMap();
        gl.on("style.load", () => applyEditorialStyle(gl));
        if (gl.isStyleLoaded()) applyEditorialStyle(gl);
        // A rejected key, unreachable style, failed tile or missing worker
        // never throws; MapLibre emits "error" and would leave a blank
        // paper frame. Fall back until the first full render ("idle");
        // after that, errors are transient tile misses on a working map.
        let rendered = false;
        gl.on("idle", () => {
          rendered = true;
        });
        gl.on("error", () => {
          if (!rendered && !cancelled) onFail();
        });
      })
      .catch(() => {
        if (layer) map.removeLayer(layer);
        layer = undefined;
        if (!cancelled) onFail();
      });

    return () => {
      cancelled = true;
      if (layer) map.removeLayer(layer);
    };
  }, [map, onFail]);

  return null;
}

/**
 * Shared basemap for CityMap and AdminMap: the CARTO voyager vector style
 * repainted to Design.md tokens, or the sepia voyager raster without WebGL.
 */
export function EditorialBasemap() {
  const [vector, setVector] = useState(hasWebGL);
  const [fallBack] = useState(() => () => setVector(false));

  return vector ? (
    <VectorBasemap onFail={fallBack} />
  ) : (
    <TileLayer
      url={rasterTileUrl(CARTO_KEY)}
      attribution={ATTRIBUTION}
      subdomains="abcd"
      className={RASTER_FALLBACK_CLASS}
    />
  );
}
