import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdminMasthead } from "@/components/admin/AdminMasthead";

function precedes(a: Element, b: Element): boolean {
  return Boolean(
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
  );
}

describe("AdminMasthead", () => {
  it("puts the BREWROUTE wordmark before the moka badge", () => {
    render(<AdminMasthead active="STREETSCAPE" curatedStops={3} />);
    const wordmark = screen.getByRole("heading", { name: "BREWROUTE" });
    expect(precedes(wordmark, screen.getByTestId("brand-badge"))).toBe(true);
  });

  it("shows ORGANIZER as current and EXPLORER linking to /", () => {
    render(<AdminMasthead active="CAFÉS" curatedStops={3} />);
    const group = screen.getByRole("group", { name: "Switch view" });
    expect(within(group).getByText("ORGANIZER")).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      within(group).queryByRole("link", { name: "ORGANIZER" })
    ).not.toBeInTheDocument();
    expect(
      within(group).getByRole("link", { name: "EXPLORER" })
    ).toHaveAttribute("href", "/");
    expect(group.className).not.toContain("awa-btn");
  });

  it("keeps the organizer tabs and stacks nav, switch, then counter", () => {
    render(<AdminMasthead active="RAFFLE" curatedStops={5} />);
    const nav = screen.getByRole("navigation", { name: "Organizer sections" });
    expect(within(nav).getByRole("link", { name: "RAFFLE" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    const group = screen.getByRole("group", { name: "Switch view" });
    const counter = screen.getByText("5 CURATED STOPS");
    expect(precedes(nav, group)).toBe(true);
    expect(precedes(group, counter)).toBe(true);
  });
});
