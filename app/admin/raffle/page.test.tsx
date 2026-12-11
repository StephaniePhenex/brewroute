import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RaffleDashboardProps } from "@/app/admin/raffle/RaffleDashboard";
import {
  ACTIVE_SEASON,
  ADMIN_SEASONS,
  ARCHIVED_SEASON,
  MANAGED_CAFES,
} from "@/components/admin/fixtures";

const mocks = vi.hoisted(() => ({
  client: { from: () => undefined },
  getAdminSeasons: vi.fn(),
  getSeasonCafes: vi.fn(),
  getDashboard: vi.fn(),
  viewProps: vi.fn(),
  deskActions: {
    previewRaffle: vi.fn(),
    runRaffle: vi.fn(),
    verifyRaffle: vi.fn(),
    updateRaffleConfig: vi.fn(),
  },
}));

vi.mock("@/app/admin/raffle/actions", () => mocks.deskActions);
vi.mock("@/app/admin/raffle/requestRaffle", () => ({
  getRequestRaffleActions: () => ({ getDashboard: mocks.getDashboard }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(() => mocks.client),
}));
vi.mock("@/lib/queries/admin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries/admin")>()),
  getAdminSeasons: mocks.getAdminSeasons,
  getSeasonCafes: mocks.getSeasonCafes,
}));
vi.mock("@/app/admin/raffle/RaffleDashboard", () => ({
  RaffleDashboard: (props: RaffleDashboardProps) => {
    mocks.viewProps(props);
    return <div data-testid="raffle-dashboard" />;
  },
}));

const { default: AdminRafflePage, dynamic } =
  await import("@/app/admin/raffle/page");

const DASHBOARD = { season: { id: ACTIVE_SEASON.id }, participants: [] };

async function renderPage(season?: string) {
  render(await AdminRafflePage({ searchParams: Promise.resolve({ season }) }));
  return mocks.viewProps.mock.lastCall?.[0] as RaffleDashboardProps;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAdminSeasons.mockResolvedValue(ADMIN_SEASONS);
  mocks.getSeasonCafes.mockResolvedValue(MANAGED_CAFES);
  mocks.getDashboard.mockResolvedValue({ status: 200, dashboard: DASHBOARD });
});

describe("/admin/raffle page", () => {
  it("is rendered per request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("shows the RAFFLE masthead tab and the ACTIVE season's desk", async () => {
    const props = await renderPage();
    expect(screen.getByRole("link", { name: "RAFFLE" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(mocks.getDashboard).toHaveBeenCalledWith(ACTIVE_SEASON.id);
    expect(props.dashboard).toBe(DASHBOARD);
    expect(props.seasons).toBe(ADMIN_SEASONS);
    expect(props.actions).toEqual(mocks.deskActions);
  });

  it("follows ?season= to another known season", async () => {
    await renderPage(ARCHIVED_SEASON.id);
    expect(mocks.getDashboard).toHaveBeenCalledWith(ARCHIVED_SEASON.id);
  });

  it("counts only live cafés in the masthead", async () => {
    await renderPage();
    const live = MANAGED_CAFES.filter((c) => c.deletedAt === null).length;
    expect(screen.getByText(`${live} CURATED STOPS`)).toBeInTheDocument();
  });

  it("passes no dashboard when there are no seasons", async () => {
    mocks.getAdminSeasons.mockResolvedValue([]);
    const props = await renderPage();
    expect(props.dashboard).toBeNull();
    expect(mocks.getDashboard).not.toHaveBeenCalled();
  });

  it("passes no dashboard when the desk read is denied", async () => {
    mocks.getDashboard.mockResolvedValue({ status: 403, formError: "no" });
    expect((await renderPage()).dashboard).toBeNull();
  });
});
