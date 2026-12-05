import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CafeTable, type CafeTableProps } from "@/components/admin/CafeTable";
import { MANAGED_CAFES } from "@/components/admin/fixtures";

function renderTable(props: Partial<CafeTableProps> = {}) {
  const user = userEvent.setup();
  const handlers = {
    onSelect: vi.fn(),
    onRemove: vi.fn(),
    onRestore: vi.fn(),
  };
  render(
    <CafeTable
      cafes={MANAGED_CAFES}
      selectedCafeId={null}
      {...handlers}
      {...props}
    />
  );
  return { user, ...handlers };
}

const row = (id: string) => within(screen.getByTestId(`cafe-row-${id}`));
const rowIds = () =>
  screen
    .getAllByTestId(/^cafe-row-/)
    .map((el) => el.getAttribute("data-testid")!.replace("cafe-row-", ""));

describe("CafeTable stop order (AC 2.8)", () => {
  it("orders rows by sortOrder", () => {
    renderTable();
    expect(rowIds()).toEqual([
      "cafe-lantern",
      "cafe-marigold",
      "cafe-fern",
      "cafe-rosehip",
    ]);
  });

  it("numbers live cafés 01… in stop order, skipping retired ones", () => {
    renderTable();
    expect(row("cafe-lantern").getByText("01")).toBeInTheDocument();
    expect(row("cafe-fern").getByText("02")).toBeInTheDocument();
    expect(row("cafe-rosehip").getByText("03")).toBeInTheDocument();
    expect(row("cafe-marigold").queryByText(/^0\d$/)).not.toBeInTheDocument();
  });
});

describe("CafeTable soft delete and restore (AC 2.5, 2.7)", () => {
  it("shows Remove on live rows and Restore on retired rows", () => {
    renderTable();
    for (const id of ["cafe-lantern", "cafe-fern", "cafe-rosehip"]) {
      expect(row(id).getByRole("button", { name: /remove/i })).toBeEnabled();
      expect(
        row(id).queryByRole("button", { name: /restore/i })
      ).not.toBeInTheDocument();
    }
    expect(
      row("cafe-marigold").getByRole("button", { name: /restore/i })
    ).toBeEnabled();
    expect(
      row("cafe-marigold").queryByRole("button", { name: /remove/i })
    ).not.toBeInTheDocument();
    expect(row("cafe-marigold").getByText(/retired/i)).toBeInTheDocument();
  });

  it("never offers a hard delete", () => {
    renderTable();
    expect(
      screen.queryByRole("button", { name: /delete/i })
    ).not.toBeInTheDocument();
  });

  it("Remove calls onRemove with the café id only", async () => {
    const { user, onRemove, onRestore, onSelect } = renderTable();
    await user.click(row("cafe-fern").getByRole("button", { name: /remove/i }));
    expect(onRemove).toHaveBeenCalledExactlyOnceWith("cafe-fern");
    expect(onRestore).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("Restore calls onRestore with the café id only", async () => {
    const { user, onRemove, onRestore } = renderTable();
    await user.click(
      row("cafe-marigold").getByRole("button", { name: /restore/i })
    );
    expect(onRestore).toHaveBeenCalledExactlyOnceWith("cafe-marigold");
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("disables the in-flight row's button", () => {
    renderTable({ pendingCafeId: "cafe-fern" });
    expect(
      row("cafe-fern").getByRole("button", { name: /remove/i })
    ).toBeDisabled();
    expect(
      row("cafe-lantern").getByRole("button", { name: /remove/i })
    ).toBeEnabled();
  });
});

describe("CafeTable selection (AC 2.1)", () => {
  it("Edit loads that café", async () => {
    const { user, onSelect } = renderTable();
    await user.click(
      row("cafe-rosehip").getByRole("button", { name: /edit/i })
    );
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("cafe-rosehip");
  });

  it("marks the selected row", () => {
    renderTable({ selectedCafeId: "cafe-lantern" });
    expect(screen.getByTestId("cafe-row-cafe-lantern")).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByTestId("cafe-row-cafe-fern")).toHaveAttribute(
      "aria-selected",
      "false"
    );
  });

  it("shows an empty state for a season with no cafés", () => {
    renderTable({ cafes: [] });
    expect(screen.getByText(/no cafés yet/i)).toBeInTheDocument();
  });
});
