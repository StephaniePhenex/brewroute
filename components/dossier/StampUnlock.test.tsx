import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StampUnlock } from "@/components/dossier/StampUnlock";
import { mockReducedMotion } from "@/components/dossier/testUtils";

const TONE = { fill: "#F2B8C6", ink: "#5E1D2E" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("StampUnlock (AC 5.3 / AC 5.4)", () => {
  it("announces the stamp for the café", () => {
    mockReducedMotion(false);
    render(<StampUnlock cafeName="Rosehip Roasters" tone={TONE} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      /Rosehip Roasters.*stamped/i
    );
  });

  it("starts grayscale, then transitions to the café colour over 500ms", async () => {
    mockReducedMotion(false);
    render(<StampUnlock cafeName="Rosehip Roasters" tone={TONE} />);
    const stamp = screen.getByTestId("stamp-unlock");

    expect(stamp).toHaveAttribute("data-motion", "full");
    expect(stamp).toHaveClass("duration-500");
    expect(stamp).not.toHaveClass("transition-none");
    expect(stamp).toHaveStyle({ backgroundColor: TONE.fill, color: TONE.ink });

    // Locked first so the browser has a grayscale frame to transition from.
    expect(stamp).toHaveAttribute("data-state", "locked");
    expect(stamp).toHaveClass("grayscale-[0.95]");

    await waitFor(() =>
      expect(stamp).toHaveAttribute("data-state", "unlocked")
    );
    expect(stamp).toHaveClass("grayscale-0");
    expect(stamp).not.toHaveClass("grayscale-[0.95]");
    expect(screen.getByText("✓ STAMPED")).toHaveClass("animate-stamp-in");
  });

  it("renders the unlocked colour instantly under prefers-reduced-motion", () => {
    mockReducedMotion(true);
    render(<StampUnlock cafeName="Rosehip Roasters" tone={TONE} />);
    const stamp = screen.getByTestId("stamp-unlock");

    expect(stamp).toHaveAttribute("data-motion", "reduced");
    expect(stamp).toHaveAttribute("data-state", "unlocked");
    expect(stamp).toHaveClass("grayscale-0", "transition-none");
    expect(stamp).not.toHaveClass("duration-500");
    expect(screen.getByText("✓ STAMPED")).not.toHaveClass("animate-stamp-in");
  });

  it("falls back to full motion when matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    render(<StampUnlock cafeName="Rosehip Roasters" tone={TONE} />);
    expect(screen.getByTestId("stamp-unlock")).toHaveAttribute(
      "data-motion",
      "full"
    );
  });
});
