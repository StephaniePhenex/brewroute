import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  PIN_TRANSITION,
  pinIconHtml,
  setPinStamped,
  usePinIcon,
} from "@/components/map/pinIcon";

const ROSE = "#F2B8C6";

function mount(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

const root = (host: HTMLElement) =>
  host.querySelector<HTMLElement>("[data-pin]")!;
const fill = (host: HTMLElement) =>
  host.querySelector<HTMLElement>("[data-pin-fill]")!;
const badge = (host: HTMLElement) =>
  host.querySelector<HTMLElement>("[data-pin-badge]")!;

describe("pinIconHtml (AC 5.4 / AC 4.6)", () => {
  it("records the initial stamp state on a single pin root", () => {
    expect(root(mount(pinIconHtml(ROSE, false)))).toHaveAttribute(
      "data-stamped",
      "false"
    );
    expect(root(mount(pinIconHtml(ROSE, true)))).toHaveAttribute(
      "data-stamped",
      "true"
    );
  });

  it("always carries the café's pastel, so stamping is a CSS change, not new markup", () => {
    const locked = fill(mount(pinIconHtml(ROSE, false)));
    const stamped = fill(mount(pinIconHtml(ROSE, true)));
    for (const el of [locked, stamped]) {
      expect(el.style.getPropertyValue("--pin-stamped")).toBe(ROSE);
    }
    expect(locked.className).toBe(stamped.className);
  });

  it("eases fill and grayscale over 500ms and turns that off for reduced motion", () => {
    const el = fill(mount(pinIconHtml(ROSE, false)));
    expect(PIN_TRANSITION).toContain("duration-500");
    for (const cls of PIN_TRANSITION.split(" ")) expect(el).toHaveClass(cls);
    expect(el).toHaveClass("motion-reduce:transition-none");
    // Locked grayscale by default, pastel + full colour once stamped.
    expect(el).toHaveClass("bg-lockedBg", "grayscale-[0.95]");
    expect(el.className).toMatch(/data-\[stamped=true\].*bg-\(--pin-stamped\)/);
    expect(el.className).toMatch(/data-\[stamped=true\].*grayscale-0/);
  });

  it("keeps the ✓ badge in the DOM and reveals it with the same transition", () => {
    const el = badge(mount(pinIconHtml(ROSE, false)));
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el).toHaveClass("opacity-0", "duration-500");
    expect(el.className).toMatch(/data-\[stamped=true\].*opacity-100/);
  });
});

describe("setPinStamped", () => {
  it("flips the attribute on the existing node so the transition can run", () => {
    const host = mount(pinIconHtml(ROSE, false));
    const before = root(host);
    setPinStamped(host, true);
    expect(root(host)).toBe(before);
    expect(before).toHaveAttribute("data-stamped", "true");
    setPinStamped(host, false);
    expect(before).toHaveAttribute("data-stamped", "false");
  });

  it("ignores a missing marker element", () => {
    expect(() => setPinStamped(null, true)).not.toThrow();
    expect(() =>
      setPinStamped(document.createElement("div"), true)
    ).not.toThrow();
  });
});

describe("usePinIcon", () => {
  it("keeps one icon per café when it becomes stamped, so Leaflet never swaps the node", () => {
    const { result, rerender } = renderHook(
      ({ stamped }) => usePinIcon(ROSE, stamped),
      { initialProps: { stamped: false } }
    );
    const first = result.current;
    rerender({ stamped: true });
    expect(result.current).toBe(first);
  });

  it("builds the icon from the state at mount, so stamped pins don't animate on load", () => {
    const { result } = renderHook(() => usePinIcon(ROSE, true));
    const html = String(result.current.options.html);
    expect(root(mount(html))).toHaveAttribute("data-stamped", "true");
  });

  it("rebuilds only when the skin colour changes (stop reordered), keeping the current stamp", () => {
    const { result, rerender } = renderHook(
      ({ color, stamped }) => usePinIcon(color, stamped),
      { initialProps: { color: ROSE, stamped: false } }
    );
    const first = result.current;
    rerender({ color: "#9EB09E", stamped: true });
    expect(result.current).not.toBe(first);
    const host = mount(String(result.current.options.html));
    expect(fill(host).style.getPropertyValue("--pin-stamped")).toBe("#9EB09E");
    expect(root(host)).toHaveAttribute("data-stamped", "true");
  });
});
