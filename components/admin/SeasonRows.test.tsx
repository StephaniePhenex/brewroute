import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  SeasonRows,
  type SeasonRowsProps,
} from "@/components/admin/SeasonRows";
import {
  ACTIVE_SEASON,
  ADMIN_SEASONS,
  ARCHIVED_SEASON,
  DRAFT_SEASON,
} from "@/components/admin/fixtures";

function renderRows(props: Partial<SeasonRowsProps> = {}) {
  const user = userEvent.setup();
  const onSetActive = vi.fn();
  const onManage = vi.fn();
  render(
    <SeasonRows
      seasons={ADMIN_SEASONS}
      managedSeasonId={DRAFT_SEASON.id}
      onSetActive={onSetActive}
      onManage={onManage}
      {...props}
    />
  );
  return { user, onSetActive, onManage };
}

const row = (id: string) => within(screen.getByTestId(`season-row-${id}`));

describe("SeasonRows (AC 1.6–1.8)", () => {
  it("lists every season, DRAFT included, with its name and status badge", () => {
    renderRows();
    for (const season of ADMIN_SEASONS) {
      expect(row(season.id).getByText(season.name)).toBeInTheDocument();
      expect(row(season.id).getByText(season.status)).toBeInTheDocument();
    }
  });

  it("disables Set active on the ACTIVE season only (AC 1.7)", () => {
    renderRows();
    expect(
      row(ACTIVE_SEASON.id).getByRole("button", { name: /set active/i })
    ).toBeDisabled();
    expect(
      row(DRAFT_SEASON.id).getByRole("button", { name: /set active/i })
    ).toBeEnabled();
    expect(
      row(ARCHIVED_SEASON.id).getByRole("button", { name: /set active/i })
    ).toBeEnabled();
  });

  it("disables Manage on the selected season only (AC 1.7)", () => {
    renderRows({ managedSeasonId: ARCHIVED_SEASON.id });
    expect(
      row(ARCHIVED_SEASON.id).getByRole("button", { name: /manage/i })
    ).toBeDisabled();
    expect(
      row(ACTIVE_SEASON.id).getByRole("button", { name: /manage/i })
    ).toBeEnabled();
    expect(
      row(DRAFT_SEASON.id).getByRole("button", { name: /manage/i })
    ).toBeEnabled();
  });

  it("marks the managed row as current", () => {
    renderRows({ managedSeasonId: ACTIVE_SEASON.id });
    expect(
      screen.getByTestId(`season-row-${ACTIVE_SEASON.id}`)
    ).toHaveAttribute("aria-current", "true");
    expect(
      screen.getByTestId(`season-row-${DRAFT_SEASON.id}`)
    ).not.toHaveAttribute("aria-current");
  });

  it("calls onSetActive with that row's season id (AC 1.6)", async () => {
    const { user, onSetActive, onManage } = renderRows();
    await user.click(
      row(DRAFT_SEASON.id).getByRole("button", { name: /set active/i })
    );
    expect(onSetActive).toHaveBeenCalledExactlyOnceWith(DRAFT_SEASON.id);
    expect(onManage).not.toHaveBeenCalled();
  });

  it("calls onManage with that row's season id", async () => {
    const { user, onManage, onSetActive } = renderRows();
    await user.click(
      row(ACTIVE_SEASON.id).getByRole("button", { name: /manage/i })
    );
    expect(onManage).toHaveBeenCalledExactlyOnceWith(ACTIVE_SEASON.id);
    expect(onSetActive).not.toHaveBeenCalled();
  });

  it("disables every Set active while an activation is pending", () => {
    renderRows({ pendingSeasonId: DRAFT_SEASON.id });
    for (const button of screen.getAllByRole("button", {
      name: /set active/i,
    })) {
      expect(button).toBeDisabled();
    }
  });

  it("shows an empty state when there are no seasons", () => {
    renderRows({ seasons: [], managedSeasonId: null });
    expect(screen.getByText(/no seasons yet/i)).toBeInTheDocument();
  });
});
