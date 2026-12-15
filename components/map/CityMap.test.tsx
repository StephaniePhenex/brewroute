import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CityMap } from "@/components/map/CityMap";
import type { CityMapPin } from "@/components/map/types";
import { MANAGED_CAFES } from "@/components/admin/fixtures";

const pins: CityMapPin[] = MANAGED_CAFES.slice(0, 2).map((cafe, index) => ({
  cafe,
  index,
  stamped: index === 0,
}));

function renderMap(overrides = {}) {
  return render(
    <CityMap
      pins={pins}
      highlightId={null}
      onHover={vi.fn()}
      onSelect={vi.fn()}
      tags={["Quiet"]}
      selectedTags={[]}
      onToggleTag={vi.fn()}
      onClearTags={vi.fn()}
      {...overrides}
    />
  );
}

describe("CityMap", () => {
  it("uses the shared editorial basemap and print chrome", () => {
    renderMap();
    expect(document.querySelector(".editorial-raster")).not.toBeNull();
    expect(screen.getByText("500 M")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Compass/ })).toBeInTheDocument();
  });

  it("keeps the tag filter and keyboard-focusable pins", () => {
    renderMap();
    expect(screen.getByRole("button", { name: /All/ })).toBeInTheDocument();
    const markers = document.querySelectorAll(".leaflet-marker-icon");
    expect(markers).toHaveLength(2);
    expect(markers[0]).toHaveAttribute("tabindex", "0");
  });

  it("draws the concierge route as a dashed polyline (AC 7.5)", () => {
    renderMap({
      routeOverlay: {
        points: [
          { lat: 49.28, lng: -123.12 },
          { lat: 49.29, lng: -123.1 },
        ],
      },
    });
    const route = document.querySelector("path.leaflet-interactive");
    expect(route).toHaveAttribute("stroke-dasharray", "6 4");
  });

  it("no longer applies the CSS sepia filter to every tile pane", () => {
    const { container } = renderMap();
    expect(
      (container.firstElementChild as HTMLElement).className
    ).not.toContain("[&_.leaflet-tile-pane]:[filter:sepia");
  });
});
