import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExploreViewProps } from "@/components/explore/ExploreView";
import type { LiveExploreData } from "@/lib/queries/explore";
import type { ExplorerSession } from "@/lib/types/explore";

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
// ExploreView is covered on its own; here we only check what the page feeds it.
vi.mock("@/components/explore/ExploreView", () => ({
  ExploreView: (props: ExploreViewProps) => {
    mocks.viewProps(props);
    return <div data-testid="explore-view" />;
  },
}));

const { default: ExplorePage } = await import("@/app/page");

const LIVE: LiveExploreData = {
  season: {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Winter Espresso Walk",
    theme: "Short days, long pulls",
    status: "ACTIVE",
    minCheckins: 3,
    winnerCount: 2,
    raffleDrawnAt: null,
    winners: [],
  },
  cafes: [],
  reviews: [],
};

const STOP_A = "aaaaaaaa-1111-4111-8111-111111111111";
const STOP_B = "bbbbbbbb-1111-4111-8111-111111111111";

function liveCafe(id: string, latitude: number, longitude: number) {
  return {
    id,
    seasonId: LIVE.season.id,
    name: id,
    address: "1 Main St",
    latitude,
    longitude,
    tags: ["Jazz"],
    sortOrder: 0,
    deletedAt: null,
  };
}

const WITH_CAFES: LiveExploreData = {
  ...LIVE,
  cafes: [liveCafe(STOP_A, 49.1, -123.1), liveCafe(STOP_B, 49.2, -123.2)],
};

const SESSION: ExplorerSession = {
  userId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  displayName: "Wren Ito",
  role: "USER",
};

type Params = {
  demo?: string | string[];
  cafe?: string | string[];
  route?: string | string[];
};

async function renderPage(params: Params = {}) {
  render(await ExplorePage({ searchParams: Promise.resolve(params) }));
  const calls = mocks.viewProps.mock.calls;
  return calls.length
    ? (calls[calls.length - 1]![0] as ExploreViewProps)
    : null;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getExploreData.mockResolvedValue(LIVE);
  mocks.getRequestExplorerSession.mockResolvedValue(SESSION);
});

describe("EXPLORE page — live data (Issue #7)", () => {
  it("renders the ACTIVE season from Supabase with the user-scoped client", async () => {
    const props = await renderPage();
    expect(mocks.getExploreData).toHaveBeenCalledWith(mocks.client);
    expect(props?.data).toBe(LIVE);
  });

  it("passes the request's Explorer session (users.id, not a mock)", async () => {
    const props = await renderPage();
    expect(mocks.getRequestExplorerSession).toHaveBeenCalledTimes(1);
    expect(props?.session).toBe(SESSION);
  });

  it("passes null for signed-out visitors so the drawer shows sign-in (AC 5.1)", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(null);
    const props = await renderPage();
    expect(props?.session).toBeNull();
  });

  it("no longer honours the Sprint 1 ?demo=signed-out mock switch", async () => {
    const props = await renderPage({ demo: "signed-out" });
    expect(props?.session).toBe(SESSION);
  });

  it("reopens the café from ?cafe= and ignores repeated params", async () => {
    expect((await renderPage({ cafe: "c-1" }))?.initialCafeId).toBe("c-1");
    expect(
      (await renderPage({ cafe: ["c-1", "c-2"] }))?.initialCafeId
    ).toBeUndefined();
  });

  it("shows an empty state instead of the explorer when no season is ACTIVE", async () => {
    mocks.getExploreData.mockResolvedValue(null);
    const props = await renderPage();
    expect(props).toBeNull();
    expect(screen.queryByTestId("explore-view")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /no season is running/i
    );
  });
});

describe("EXPLORE page — concierge route handoff (AC 7.5)", () => {
  it("plots ?route= as an overlay in route order, highlighting stop 1", async () => {
    mocks.getExploreData.mockResolvedValue(WITH_CAFES);
    const props = await renderPage({ route: `${STOP_B},${STOP_A}` });
    expect(props?.routeOverlay).toEqual({
      points: [
        { lat: 49.2, lng: -123.2 },
        { lat: 49.1, lng: -123.1 },
      ],
      highlightCafeId: STOP_B,
    });
  });

  it("ignores a malformed or repeated ?route=", async () => {
    mocks.getExploreData.mockResolvedValue(WITH_CAFES);
    expect(
      (await renderPage({ route: `${STOP_A},javascript:alert(1)` }))
        ?.routeOverlay
    ).toBeUndefined();
    expect(
      (await renderPage({ route: [STOP_A, STOP_B] }))?.routeOverlay
    ).toBeUndefined();
  });

  it("passes no overlay without ?route=", async () => {
    mocks.getExploreData.mockResolvedValue(WITH_CAFES);
    expect((await renderPage())?.routeOverlay).toBeUndefined();
  });
});
