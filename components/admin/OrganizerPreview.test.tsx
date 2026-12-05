import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OrganizerPreviewDrawer } from "@/components/admin/OrganizerPreviewDrawer";
import type { ExploreStop } from "@/components/explore/types";
import { MOCK_CAFES, MOCK_REVIEWS } from "@/lib/mocks/explore";

const LANTERN = MOCK_CAFES[0]!;
const LANTERN_REVIEWS = MOCK_REVIEWS.filter((r) => r.cafeId === LANTERN.id);

function stop(overrides: Partial<ExploreStop> = {}): ExploreStop {
  return {
    cafe: LANTERN,
    index: 0,
    stop: "01",
    stamped: true,
    visible: true,
    reviews: LANTERN_REVIEWS,
    rating: 4.2,
    ...overrides,
  };
}

function renderDrawer(s: ExploreStop = stop()) {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(<OrganizerPreviewDrawer stop={s} onClose={onClose} />);
  return { user, onClose };
}

describe("OrganizerPreviewDrawer (AC 2.10)", () => {
  it("is a modal dialog named after the café", () => {
    renderDrawer();
    const dialog = screen.getByRole("dialog", { name: LANTERN.name });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByText(/STOP 01/)).toBeInTheDocument();
    expect(within(dialog).getByText(LANTERN.address)).toBeInTheDocument();
  });

  it("shows the read-only Organizer preview panel", () => {
    renderDrawer();
    const panel = screen.getByRole("region", { name: "Organizer preview" });
    expect(panel).toHaveTextContent(/read-only/i);
  });

  it("has no check-in form: no textarea, score picker, submit or sign-in", () => {
    renderDrawer();
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector("form")).toBeNull();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: /check in|submit|save/i })
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("link", { name: /sign in/i })
    ).not.toBeInTheDocument();
  });

  it("still shows the community ratings and tasting notes", () => {
    renderDrawer();
    expect(
      screen.getAllByRole("progressbar", {
        name: /coffee quality|ambiance|workspace/i,
      })
    ).toHaveLength(3);
    for (const review of LANTERN_REVIEWS) {
      expect(screen.getByText(review.note)).toBeInTheDocument();
    }
  });

  it("says No ratings yet for a café with no reviews, never NaN", () => {
    renderDrawer(stop({ reviews: [], rating: null }));
    expect(screen.getAllByText(/no ratings yet/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("dialog")).not.toHaveTextContent("NaN");
  });

  it("focuses ✕ on open and keeps Tab inside the drawer", async () => {
    const { user } = renderDrawer();
    const close = screen.getByRole("button", { name: /close/i });
    const apple = screen.getByRole("link", { name: /apple maps/i });
    expect(close).toHaveFocus();

    await user.tab({ shift: true });
    expect(apple).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
  });

  it("closes from the scrim", async () => {
    const { user, onClose } = renderDrawer();
    const scrim = screen.getByRole("dialog").previousElementSibling!;
    await user.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes from ✕ and Escape", async () => {
    const { user, onClose } = renderDrawer();
    await user.click(screen.getByRole("button", { name: /close/i }));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
