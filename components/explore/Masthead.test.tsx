import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Masthead } from "@/components/explore/Masthead";

const SWITCH = { name: "Switch view" };

function precedes(a: Element, b: Element): boolean {
  return Boolean(
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
  );
}

describe("Masthead brand lockup", () => {
  it("puts the BREWROUTE wordmark before the moka badge", () => {
    render(<Masthead active="EXPLORE" counter="SIGNED OUT" />);
    const wordmark = screen.getByRole("heading", { name: "BREWROUTE" });
    expect(precedes(wordmark, screen.getByTestId("brand-badge"))).toBe(true);
  });
});

describe("Masthead EXPLORER | ORGANIZER switch", () => {
  it("is hidden from an anonymous visitor", () => {
    render(<Masthead active="EXPLORE" counter="SIGNED OUT" />);
    expect(screen.queryByRole("group", SWITCH)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("is hidden from a signed-in USER", () => {
    render(
      <Masthead
        active="EXPLORE"
        counter="1/4 STAMPS"
        onSignOut={vi.fn()}
        isAdmin={false}
      />
    );
    expect(screen.queryByRole("group", SWITCH)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign out" })
    ).toBeInTheDocument();
  });

  it("is hidden while signed out even if isAdmin leaks through", () => {
    render(<Masthead active="STAMP" counter="SIGNED OUT" isAdmin />);
    expect(screen.queryByRole("group", SWITCH)).not.toBeInTheDocument();
  });

  it("shows EXPLORER as current and ORGANIZER linking to /admin for an ADMIN", () => {
    render(
      <Masthead
        active="EXPLORE"
        counter="1/4 STAMPS"
        onSignOut={vi.fn()}
        isAdmin
      />
    );
    const group = screen.getByRole("group", SWITCH);
    expect(within(group).getByText("EXPLORER")).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      within(group).queryByRole("link", { name: "EXPLORER" })
    ).not.toBeInTheDocument();
    expect(
      within(group).getByRole("link", { name: "ORGANIZER" })
    ).toHaveAttribute("href", "/admin");
  });

  it("is flat: no hard-offset shadow class", () => {
    render(
      <Masthead
        active="EXPLORE"
        counter="0/4 STAMPS"
        onSignOut={vi.fn()}
        isAdmin
      />
    );
    const group = screen.getByRole("group", SWITCH);
    expect(group.className).not.toContain("awa-btn");
    expect(group).toHaveClass("rounded-full");
  });

  it("stacks nav, switch, counter, then auth control", () => {
    render(
      <Masthead
        active="EXPLORE"
        counter="1/4 STAMPS"
        onSignOut={vi.fn()}
        isAdmin
      />
    );
    const nav = screen.getByRole("navigation", { name: "Explorer sections" });
    const group = screen.getByRole("group", SWITCH);
    const counter = screen.getByText("1/4 STAMPS");
    const signOut = screen.getByRole("button", { name: "Sign out" });
    expect(precedes(nav, group)).toBe(true);
    expect(precedes(group, counter)).toBe(true);
    expect(precedes(counter, signOut)).toBe(true);
  });
});
