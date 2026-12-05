import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastMessage } from "@/components/admin/contracts";
import {
  TOAST_DURATION_MS,
  Toast,
  toastTone,
  type ToastTone,
} from "@/components/admin/Toast";

describe("toastTone (Design §4)", () => {
  it.each<[number, ToastTone]>([
    [200, "sage"],
    [201, "sage"],
    [302, "slate"],
    [409, "mustard"],
    [400, "burg"],
    [403, "burg"],
    [404, "burg"],
    [500, "burg"],
  ])("maps %i to %s", (status, tone) => {
    expect(toastTone(status)).toBe(tone);
  });
});

describe("Toast", () => {
  const SAVED: ToastMessage = { status: 201, message: "Café saved." };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a polite live region mounted even with no toast", () => {
    render(<Toast toast={null} onDismiss={vi.fn()} />);
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toBeEmptyDOMElement();
  });

  it("shows the message beside its HTTP status block", () => {
    render(<Toast toast={SAVED} onDismiss={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Café saved.");
    expect(screen.getByTestId("toast-status")).toHaveTextContent("201");
  });

  it.each<[number, string]>([
    [200, "bg-sage"],
    [302, "bg-slate"],
    [409, "bg-mustard"],
    [400, "bg-burg"],
  ])("colours a %i status block %s", (status, token) => {
    render(<Toast toast={{ status, message: "x" }} onDismiss={vi.fn()} />);
    expect(screen.getByTestId("toast-status")).toHaveClass(token);
  });

  it("auto-dismisses after 3.6 s", () => {
    const onDismiss = vi.fn();
    render(<Toast toast={SAVED} onDismiss={onDismiss} />);

    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS - 1));
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(TOAST_DURATION_MS).toBe(3600);
  });

  it("restarts the timer when a new toast replaces the old one", () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Toast toast={SAVED} onDismiss={onDismiss} />);

    act(() => vi.advanceTimersByTime(3000));
    rerender(
      <Toast
        toast={{ status: 400, message: "Fix the highlighted fields." }}
        onDismiss={onDismiss}
      />
    );
    act(() => vi.advanceTimersByTime(3000));
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(600));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("does not set a timer when there is no toast", () => {
    const onDismiss = vi.fn();
    render(<Toast toast={null} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(10_000));
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
