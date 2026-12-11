import { render, screen } from "@testing-library/react";
import { MapContainer } from "react-leaflet";
import { describe, expect, it } from "vitest";
import {
  CompassRose,
  MapChrome,
  PaperGrain,
  ScaleBar,
} from "@/components/map/MapChrome";

describe("ScaleBar", () => {
  it("shows a two-tone 500 M bar of the given width, above the attribution", () => {
    render(<ScaleBar meters={500} label="500 M" widthPx={100} />);
    const bar = screen.getByRole("img", { name: "Scale: 500 metres" });
    expect(bar).toHaveClass("pointer-events-none");
    expect(screen.getByText("500 M")).toBeInTheDocument();
    const segments = bar.querySelectorAll("[data-segment]");
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveClass("bg-ink");
    expect(segments[1]).toHaveClass("bg-paper");
    expect(bar.querySelector("[data-bar]")).toHaveStyle({ width: "100px" });
  });
});

describe("CompassRose", () => {
  it("is a non-interactive circle with an N and a burgundy/ivory needle", () => {
    render(<CompassRose />);
    const rose = screen.getByRole("img", { name: "Compass: north is up" });
    expect(rose).toHaveClass("pointer-events-none");
    expect(rose.textContent).toContain("N");
    expect(rose.innerHTML).toContain("#6B2133");
    expect(rose.innerHTML).toContain("#F7F3E8");
  });
});

describe("PaperGrain", () => {
  it("is a hidden, non-interactive texture overlay", () => {
    const { container } = render(<PaperGrain />);
    const grain = container.firstElementChild as HTMLElement;
    expect(grain).toHaveAttribute("aria-hidden", "true");
    expect(grain).toHaveClass("pointer-events-none");
  });
});

describe("MapChrome", () => {
  it("renders the scale bar, compass and grain inside a Leaflet map", () => {
    render(
      <MapContainer center={[49.2827, -123.1207]} zoom={15}>
        <MapChrome />
      </MapContainer>
    );
    expect(screen.getByText("500 M")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Compass/ })).toBeInTheDocument();
    expect(document.querySelector("[data-paper-grain]")).not.toBeNull();
  });

  it("never intercepts pointer events (pins, AC 2.1 clicks, AC 7.5 routes)", () => {
    render(
      <MapContainer center={[49.2827, -123.1207]} zoom={15}>
        <MapChrome />
      </MapContainer>
    );
    const frame = document.querySelector("[data-map-chrome]");
    expect(frame).toHaveClass("pointer-events-none");
  });
});
