import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminMap } from "@/components/admin/AdminMap";
import { MANAGED_CAFES } from "@/components/admin/fixtures";

function renderMap(overrides = {}) {
  return render(
    <AdminMap
      pins={MANAGED_CAFES.slice(0, 2).map((cafe, index) => ({ cafe, index }))}
      selectedCafeId={null}
      draft={null}
      onMapClick={vi.fn()}
      onSelectCafe={vi.fn()}
      {...overrides}
    />
  );
}

describe("AdminMap", () => {
  it("uses the shared editorial basemap and print chrome", () => {
    renderMap();
    expect(document.querySelector(".editorial-raster")).not.toBeNull();
    expect(screen.getByText("500 M")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Compass/ })).toBeInTheDocument();
  });

  it("keeps click-to-place coordinates (AC 2.1)", () => {
    const onMapClick = vi.fn();
    renderMap({ onMapClick });
    // The print chrome sits over the map; a click must still reach Leaflet.
    fireEvent.click(document.querySelector(".leaflet-container")!, {
      clientX: 10,
      clientY: 10,
    });
    expect(onMapClick).toHaveBeenCalledTimes(1);
    const [latlng] = onMapClick.mock.calls[0];
    expect(Object.keys(latlng).sort()).toEqual(["lat", "lng"]);
    expect(Number.isFinite(latlng.lat)).toBe(true);
    expect(Number.isFinite(latlng.lng)).toBe(true);
  });

  it("keeps café pins editable by keyboard", () => {
    renderMap();
    const pins = screen.getAllByRole("button", { name: /^Edit / });
    expect(pins.length).toBe(2);
  });

  it("draws the dashed draft marker", () => {
    renderMap({ draft: { latitude: 49.28, longitude: -123.12 } });
    expect(
      document.querySelector("path[stroke-dasharray='4 3']")
    ).not.toBeNull();
  });
});
