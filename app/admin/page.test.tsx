import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { liveCafes } from "@/lib/exploreUtils";
import { MOCK_EXPLORE_DATA } from "@/lib/mocks/explore";

const mocks = vi.hoisted(() => ({
  client: { from: () => undefined },
  getExploreData: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(() => mocks.client),
}));
vi.mock("@/lib/queries/explore", () => ({
  getExploreData: mocks.getExploreData,
}));

const { default: AdminStreetscapePage, dynamic } =
  await import("@/app/admin/page");

const LIVE = liveCafes(MOCK_EXPLORE_DATA.cafes);
const RETIRED = MOCK_EXPLORE_DATA.cafes.filter((c) => c.deletedAt !== null);

async function renderPage() {
  const user = userEvent.setup();
  render(await AdminStreetscapePage());
  return { user };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getExploreData.mockResolvedValue(MOCK_EXPLORE_DATA);
});

describe("/admin STREETSCAPE (AC 2.9)", () => {
  it("is rendered per request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("reads the ACTIVE season with the user-scoped client", async () => {
    await renderPage();
    expect(mocks.getExploreData).toHaveBeenCalledExactlyOnceWith(mocks.client);
  });

  it("renders one storefront per live café, retired ones omitted", async () => {
    expect(RETIRED.length).toBeGreaterThan(0);
    await renderPage();

    for (const cafe of LIVE) {
      expect(screen.getByTestId(`storefront-${cafe.id}`)).toBeInTheDocument();
    }
    for (const cafe of RETIRED) {
      expect(
        screen.queryByTestId(`storefront-${cafe.id}`)
      ).not.toBeInTheDocument();
    }
  });

  it("renders every storefront in full colour (stamped)", async () => {
    await renderPage();
    for (const cafe of LIVE) {
      const storefront = screen.getByTestId(`storefront-${cafe.id}`);
      expect(storefront).toHaveAccessibleName(/, stamped$/);
      expect(storefront.querySelector("svg")).toHaveAttribute(
        "data-stamped",
        "true"
      );
    }
  });

  it("links Manage this street to the CAFÉS tab", async () => {
    await renderPage();
    expect(
      screen.getByRole("link", { name: /manage this street/i })
    ).toHaveAttribute("href", "/admin/cafes");
  });

  it("shows the organizer masthead with STREETSCAPE active", async () => {
    await renderPage();
    const nav = screen.getByRole("navigation", { name: /organizer sections/i });
    const current = within(nav).getByRole("link", { current: "page" });
    expect(current).toHaveTextContent("STREETSCAPE");
    expect(current).toHaveAttribute("href", "/admin");
    expect(within(nav).getByRole("link", { name: "CAFÉS" })).toHaveAttribute(
      "href",
      "/admin/cafes"
    );
    expect(within(nav).getByRole("link", { name: "RAFFLE" })).toHaveAttribute(
      "href",
      "/admin/raffle"
    );
    expect(
      screen.getByText(`${LIVE.length} CURATED STOPS`)
    ).toBeInTheDocument();
  });

  it("opens the read-only organizer preview from a storefront (AC 2.10)", async () => {
    const { user } = await renderPage();
    await user.click(screen.getByTestId(`storefront-${LIVE[0]!.id}`));

    const dialog = screen.getByRole("dialog", { name: LIVE[0]!.name });
    expect(
      within(dialog).getByRole("region", { name: "Organizer preview" })
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("points to CAFÉS when no season is ACTIVE", async () => {
    mocks.getExploreData.mockResolvedValue(null);
    await renderPage();

    expect(screen.getByText(/no season is active/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /manage seasons/i })
    ).toHaveAttribute("href", "/admin/cafes");
    expect(screen.queryByTestId(/^storefront-/)).not.toBeInTheDocument();
  });
});
