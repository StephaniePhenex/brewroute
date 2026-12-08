import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConciergeViewProps } from "@/app/concierge/ConciergeView";
import { MOCK_EXPLORER } from "@/lib/mocks/explore";
import type { LiveExploreData } from "@/lib/queries/explore";

const mocks = vi.hoisted(() => ({
  client: { from: () => undefined },
  getExploreData: vi.fn(),
  getRequestExplorerSession: vi.fn(),
  viewProps: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(() => mocks.client),
}));
vi.mock("@/lib/queries/explore", () => ({
  getExploreData: mocks.getExploreData,
}));
vi.mock("@/lib/auth/requestSession", () => ({
  getRequestExplorerSession: mocks.getRequestExplorerSession,
}));
vi.mock("@/app/concierge/ConciergeView", () => ({
  ConciergeView: (props: ConciergeViewProps) => {
    mocks.viewProps(props);
    return <div data-testid="concierge-view" />;
  },
}));
vi.mock("@/app/concierge/actions", () => ({ planRouteAction: vi.fn() }));

const { default: ConciergePage, dynamic } =
  await import("@/app/concierge/page");

const SEASON_ID = "11111111-1111-4111-8111-111111111111";

function cafe(id: string, sortOrder: number) {
  return {
    id,
    seasonId: SEASON_ID,
    name: `Café ${id}`,
    address: "1 Main St",
    latitude: 49.28,
    longitude: -123.12,
    tags: ["Jazz"],
    sortOrder,
    deletedAt: null,
  };
}

const LIVE: LiveExploreData = {
  season: {
    id: SEASON_ID,
    name: "Winter Espresso Walk",
    theme: "Short days, long pulls",
    status: "ACTIVE",
    minCheckins: 3,
    winnerCount: 2,
    raffleDrawnAt: null,
    winners: [],
  },
  cafes: [cafe("c1", 0), cafe("c2", 1), cafe("c3", 2)],
  reviews: [
    {
      id: "r1",
      userId: MOCK_EXPLORER.userId,
      cafeId: "c2",
      seasonId: SEASON_ID,
      coffeeQuality: 4,
      ambiance: 4,
      workspaceFriendliness: 4,
      note: "Lovely quiet corner.",
      createdAt: "2026-11-30T20:00:00.000Z",
      authorName: MOCK_EXPLORER.displayName,
    },
  ],
};

async function renderPage() {
  render(await ConciergePage());
  return mocks.viewProps.mock.calls.at(-1)?.[0] as ConciergeViewProps;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getExploreData.mockResolvedValue(LIVE);
  mocks.getRequestExplorerSession.mockResolvedValue(MOCK_EXPLORER);
});

describe("CONCIERGE page (Issue #11)", () => {
  it("is rendered per request, since the counter depends on the session", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("reads the active season with the user-scoped client", async () => {
    const props = await renderPage();
    expect(mocks.getExploreData).toHaveBeenCalledWith(mocks.client);
    expect(props.seasonName).toBe("Winter Espresso Walk");
  });

  it("shows the explorer's X/Y STAMPS counter (AC 4.1)", async () => {
    const props = await renderPage();
    expect(props.counter).toBe("1/3 STAMPS");
    expect(props.session).toBe(MOCK_EXPLORER);
  });

  it("reads SIGNED OUT without a session", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(null);
    const props = await renderPage();
    expect(props.counter).toBe("SIGNED OUT");
    expect(props.session).toBeNull();
  });

  it("still renders the planner when no season is ACTIVE", async () => {
    mocks.getExploreData.mockResolvedValue(null);
    const props = await renderPage();
    expect(props.seasonName).toBeNull();
  });

  it("wires the planner to the planRoute Server Action", async () => {
    const { planRouteAction } = await import("@/app/concierge/actions");
    const props = await renderPage();
    expect(props.onPlan).toBe(planRouteAction);
  });
});
