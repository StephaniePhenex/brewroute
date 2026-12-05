import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SeasonBadge } from "@/components/admin/SeasonBadge";
import type { SeasonStatus } from "@/lib/types/explore";

describe("SeasonBadge (AC 1.8)", () => {
  it.each<[SeasonStatus, string]>([
    ["ACTIVE", "bg-mustard"],
    ["ARCHIVED", "bg-slate"],
    ["DRAFT", "bg-paper"],
  ])("renders %s on the %s token", (status, token) => {
    render(<SeasonBadge status={status} />);
    const badge = screen.getByText(status);
    expect(badge).toHaveClass(token);
    expect(badge).toHaveClass("border-ink");
  });

  it("uses only its own status token", () => {
    render(<SeasonBadge status="DRAFT" />);
    const badge = screen.getByText("DRAFT");
    expect(badge).not.toHaveClass("bg-mustard");
    expect(badge).not.toHaveClass("bg-slate");
  });
});
