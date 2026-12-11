import { act, render, waitFor } from "@testing-library/react";
import L from "leaflet";
import { MapContainer } from "react-leaflet";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorialBasemap } from "@/components/map/EditorialBasemap";
import { EDITORIAL } from "@/components/map/editorialStyle";

const webgl = vi.hoisted(() => ({ on: false }));
const plugin = vi.hoisted(() => ({
  fail: false,
  options: undefined as unknown,
  glMap: undefined as unknown,
}));

const worker = vi.hoisted(() => ({ setWorkerUrl: vi.fn() }));

// MapLibre's own worker URL breaks once bundled (Turbopack); we pin it.
vi.mock("maplibre-gl", () => ({
  setWorkerUrl: worker.setWorkerUrl,
  getVersion: () => "6.22.0",
}));

vi.mock("@/components/map/editorialStyle", async (orig) => ({
  ...(await orig<typeof import("@/components/map/editorialStyle")>()),
  hasWebGL: () => webgl.on,
}));

// Stand-in for the WebGL layer: a real Leaflet layer wrapping a fake GL map.
vi.mock("@maplibre/maplibre-gl-leaflet", () => ({
  maplibreGL: (options: unknown) => {
    if (plugin.fail) throw new Error("webgl context lost");
    plugin.options = options;
    const handlers: Record<string, () => void> = {};
    plugin.glMap = {
      on: (event: string, fn: () => void) => {
        handlers[event] = fn;
      },
      isStyleLoaded: () => false,
      getStyle: () => ({
        layers: [{ id: "water", type: "fill", "source-layer": "water" }],
      }),
      setPaintProperty: vi.fn(),
      emit: (event: string) => handlers[event]?.(),
    };
    const Fake = L.Layer.extend({
      onAdd() {},
      onRemove() {},
      getMaplibreMap: () => plugin.glMap,
    });
    return new Fake();
  },
}));

function mapWith() {
  return render(
    <MapContainer center={[49.2827, -123.1207]} zoom={15}>
      <EditorialBasemap />
    </MapContainer>
  );
}

afterEach(() => {
  webgl.on = false;
  plugin.fail = false;
  plugin.options = undefined;
  plugin.glMap = undefined;
});

describe("EditorialBasemap without WebGL", () => {
  it("falls back to the sepia voyager raster tiles, never a blank map", () => {
    mapWith();
    const raster = document.querySelector(".editorial-raster");
    expect(raster).not.toBeNull();
    expect(plugin.options).toBeUndefined();
  });
});

describe("EditorialBasemap with WebGL", () => {
  it("loads the CARTO voyager vector style and restyles it on style.load", async () => {
    webgl.on = true;
    mapWith();
    await waitFor(() => expect(plugin.options).toBeDefined());
    expect(worker.setWorkerUrl).toHaveBeenCalledWith(
      "/vendor/maplibre-gl-worker.mjs?v=6.22.0"
    );
    const options = plugin.options as { style: string };
    expect(options.style).toContain(
      "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
    );
    expect(document.querySelector(".editorial-raster")).toBeNull();

    const gl = plugin.glMap as {
      setPaintProperty: ReturnType<typeof vi.fn>;
      emit: (e: string) => void;
    };
    act(() => gl.emit("style.load"));
    expect(gl.setPaintProperty).toHaveBeenCalledWith(
      "water",
      "fill-color",
      EDITORIAL.water
    );
  });

  it("falls back to raster on a style, tile or worker error before the first render", async () => {
    webgl.on = true;
    mapWith();
    await waitFor(() => expect(plugin.glMap).toBeDefined());
    const gl = plugin.glMap as { emit: (e: string) => void };
    act(() => gl.emit("error"));
    await waitFor(() =>
      expect(document.querySelector(".editorial-raster")).not.toBeNull()
    );
  });

  it("keeps the vector map on a transient error after it has rendered", async () => {
    webgl.on = true;
    mapWith();
    await waitFor(() => expect(plugin.glMap).toBeDefined());
    const gl = plugin.glMap as { emit: (e: string) => void };
    act(() => gl.emit("idle"));
    act(() => gl.emit("error"));
    expect(document.querySelector(".editorial-raster")).toBeNull();
  });

  it("falls back to raster when the vector layer cannot start", async () => {
    webgl.on = true;
    plugin.fail = true;
    mapWith();
    await waitFor(() =>
      expect(document.querySelector(".editorial-raster")).not.toBeNull()
    );
  });
});
