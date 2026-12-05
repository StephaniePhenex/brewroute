import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CafesAdminProps } from "@/components/admin/CafesAdmin";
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
  viewProps: vi.fn(),
  seasonActions: {
    createSeason: vi.fn(),
    setActiveSeason: vi.fn(),
  },
  cafeActions: {
    createCafe: vi.fn(),
    updateCafe: vi.fn(),
    softDeleteCafe: vi.fn(),
    restoreCafe: vi.fn(),
  },
}));

// Partner A's Server Actions (Issue #9); only their identity matters here.
vi.mock("@/app/admin/actions/seasons", () => mocks.seasonActions);
vi.mock("@/app/admin/actions/cafes", () => mocks.cafeActions);

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(() => mocks.client),
}));
// managedSeasonId stays real: the page must resolve ?season= with it.
vi.mock("@/lib/queries/admin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/queries/admin")>()),
  getAdminSeasons: mocks.getAdminSeasons,
  getSeasonCafes: mocks.getSeasonCafes,
}));
// CafesAdmin is covered on its own; here we only check what the page feeds it.
vi.mock("@/components/admin/CafesAdmin", () => ({
  CafesAdmin: (props: CafesAdminProps) => {
    mocks.viewProps(props);
    return <div data-testid="cafes-admin" />;
  },
}));

const { default: AdminCafesPage, dynamic } =
  await import("@/app/admin/cafes/page");

async function renderPage(season?: string | string[]) {
  render(
    await AdminCafesPage({
      searchParams: Promise.resolve(season === undefined ? {} : { season }),
    })
  );
  return mocks.viewProps.mock.calls.at(-1)?.[0] as CafesAdminProps;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAdminSeasons.mockResolvedValue(ADMIN_SEASONS);
  mocks.getSeasonCafes.mockResolvedValue(MANAGED_CAFES);
});

describe("/admin/cafes page (AC 1.5, 2.1)", () => {
  it("is rendered per request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("reads every season with the user-scoped client", async () => {
    const props = await renderPage();
    expect(mocks.getAdminSeasons).toHaveBeenCalledExactlyOnceWith(mocks.client);
    expect(props.seasons).toBe(ADMIN_SEASONS);
  });

  it("manages the season named by ?season=<id> and loads its cafés", async () => {
    const props = await renderPage(ARCHIVED_SEASON.id);
    expect(props.managedSeasonId).toBe(ARCHIVED_SEASON.id);
    expect(mocks.getSeasonCafes).toHaveBeenCalledExactlyOnceWith(
      mocks.client,
      ARCHIVED_SEASON.id
    );
    expect(props.cafes).toBe(MANAGED_CAFES);
  });

  it("falls back to the ACTIVE season without a valid ?season", async () => {
    expect((await renderPage()).managedSeasonId).toBe(ACTIVE_SEASON.id);
    expect((await renderPage("unknown")).managedSeasonId).toBe(
      ACTIVE_SEASON.id
    );
  });

  it("passes no cafés and skips the café read when there are no seasons", async () => {
    mocks.getAdminSeasons.mockResolvedValue([]);
    const props = await renderPage(ACTIVE_SEASON.id);

    expect(props.managedSeasonId).toBeNull();
    expect(props.cafes).toEqual([]);
    expect(mocks.getSeasonCafes).not.toHaveBeenCalled();
  });

  it("passes the real organizer Server Actions instead of the pending default (Issue #9)", async () => {
    const actions = (await renderPage()).actions;
    expect(actions).toBeDefined();
    expect(actions!.createSeason).toBe(mocks.seasonActions.createSeason);
    expect(actions!.setActiveSeason).toBe(mocks.seasonActions.setActiveSeason);
    expect(actions!.createCafe).toBe(mocks.cafeActions.createCafe);
    expect(actions!.updateCafe).toBe(mocks.cafeActions.updateCafe);
    expect(actions!.softDeleteCafe).toBe(mocks.cafeActions.softDeleteCafe);
    expect(actions!.restoreCafe).toBe(mocks.cafeActions.restoreCafe);
  });
});
