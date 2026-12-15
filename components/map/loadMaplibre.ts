import type L from "leaflet";

// Bundlers rewrite maplibre's `import.meta.url`, so its default worker URL
// 404s under Turbopack. scripts/copy-maplibre-worker.mjs copies the
// self-contained worker module into public/ on install; point MapLibre there.
export const MAPLIBRE_WORKER_PATH = "/vendor/maplibre-gl-worker.mjs";

/** Loads MapLibre and the Leaflet bridge only when WebGL is available. */
export async function loadMaplibreGL(): Promise<typeof L.maplibreGL> {
  const [maplibre, bridge] = await Promise.all([
    import("maplibre-gl"),
    import("@maplibre/maplibre-gl-leaflet"),
  ]);
  maplibre.setWorkerUrl(`${MAPLIBRE_WORKER_PATH}?v=${maplibre.getVersion()}`);
  return bridge.maplibreGL;
}
