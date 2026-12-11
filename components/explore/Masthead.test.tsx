import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Masthead } from "@/components/explore/Masthead";

describe("Masthead organizer link", () => {
  it("hides ORGANIZER VIEW from an anonymous visitor", () => {
    render(<Masthead active="EXPLORE" counter="SIGNED OUT" />);
    expect(
      screen.queryByRole("link", { name: "ORGANIZER VIEW" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("hides ORGANIZER VIEW from a signed-in USER", () => {
    render(
      <Masthead
        active="EXPLORE"
        counter="1/4 STAMPS"
        onSignOut={vi.fn()}
        isAdmin={false}
      />
    );
    expect(
      screen.queryByRole("link", { name: "ORGANIZER VIEW" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign out" })
    ).toBeInTheDocument();
  });

  it("shows ORGANIZER VIEW to /admin for a signed-in ADMIN", () => {
    render(
      <Masthead
        active="EXPLORE"
        counter="1/4 STAMPS"
        onSignOut={vi.fn()}
        isAdmin
      />
    );
    expect(
      screen.getByRole("link", { name: "ORGANIZER VIEW" })
    ).toHaveAttribute("href", "/admin");
    expect(
      screen.getByRole("button", { name: "Sign out" })
    ).toBeInTheDocument();
  });

  it("never shows ORGANIZER VIEW while signed out, even if isAdmin leaks through", () => {
    render(<Masthead active="STAMP" counter="SIGNED OUT" isAdmin />);
    expect(
      screen.queryByRole("link", { name: "ORGANIZER VIEW" })
    ).not.toBeInTheDocument();
  });
});
