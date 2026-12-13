import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConciergeView, type ConciergeViewProps } from "./ConciergeView";
import type { PlanRouteResult } from "@/lib/concierge/planRoute";
import { MOCK_EXPLORER } from "@/lib/mocks/explore";

const clerk = vi.hoisted(() => ({ signOut: vi.fn(), push: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: clerk.signOut }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: clerk.push, refresh: vi.fn() }),
}));

const C1 = "11111111-2222-4333-8444-555555555555";
const C2 = "66666666-2222-4333-8444-555555555555";

const OK: PlanRouteResult = {
  status: 200,
  steps: [
    { tool: "getSeasonalCafes", detail: "2 cafés matched Quiet / Reading." },
    { tool: "searchCafeReviews", detail: "3 of 4 notes mention quiet." },
    {
      tool: "calculateRouteOrder",
      detail: "Paper Lantern → Quiet Quarter · 1.2 km · 55 min by foot.",
    },
  ],
  itinerary: {
    stops: [
      {
        cafeId: C1,
        name: "Paper Lantern",
        legKm: 0,
        citation: "Fruity pour-over and a quiet corner.",
      },
      {
        cafeId: C2,
        name: "Quiet Quarter",
        legKm: 1.24,
        citation: "Rated 4.3 / 5",
      },
    ],
    totalKm: 1.24,
    totalMinutes: 55.4,
    timeBudget: 120,
    mode: "foot",
  },
  narrative: "Start slow at Paper Lantern, then wander east.",
};

function renderView(overrides: Partial<ConciergeViewProps> = {}) {
  const onPlan = vi.fn<ConciergeViewProps["onPlan"]>(async () => OK);
  const onRedirect = vi.fn();
  const props: ConciergeViewProps = {
    seasonName: "Winter Espresso Walk",
    counter: "1/3 STAMPS",
    session: MOCK_EXPLORER,
    onPlan,
    onRedirect,
    ...overrides,
  };
  render(<ConciergeView {...props} />);
  return { onPlan: props.onPlan as typeof onPlan, onRedirect };
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /plan my route/i }));
  });
}

function logLines() {
  return within(screen.getByRole("log")).queryAllByRole("listitem");
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("CONCIERGE masthead", () => {
  it("highlights CONCIERGE and shows the stamp counter (AC 4.1)", () => {
    renderView();
    expect(screen.getByRole("link", { name: "CONCIERGE" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByText("1/3 STAMPS")).toBeInTheDocument();
    expect(screen.getByText("Winter Espresso Walk")).toBeInTheDocument();
  });
});

describe("AC 7.1 — planner form", () => {
  it("defaults to Quiet / Reading, Fruity / floral, 120 minutes on foot", () => {
    renderView();
    const moods = screen.getByRole("group", { name: /mood/i });
    const flavors = screen.getByRole("group", { name: /flavor/i });
    expect(
      within(moods).getByRole("button", { name: "Quiet / Reading" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(moods).getByRole("button", { name: "Jazz" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(
      within(flavors).getByRole("button", { name: "Fruity / floral" })
    ).toHaveAttribute("aria-pressed", "true");

    const budget = screen.getByRole("combobox", { name: /time budget/i });
    expect(budget).toHaveValue("120");
    expect(
      within(budget)
        .getAllByRole("option")
        .map((o) => o.getAttribute("value"))
    ).toEqual(["60", "90", "120", "180"]);

    const mode = screen.getByRole("radiogroup", { name: /travel mode/i });
    expect(within(mode).getByRole("radio", { name: /foot/i })).toBeChecked();
    expect(
      within(mode).getByRole("radio", { name: /bike/i })
    ).not.toBeChecked();
  });

  it("counts the prompt as n/500", () => {
    renderView();
    expect(screen.getByText("0/500")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: /describe/i }), {
      target: { value: "jazz ☕" },
    });
    expect(screen.getByText("6/500")).toBeInTheDocument();
  });

  it("submits the prompt, chips, budget and mode the explorer chose", async () => {
    const { onPlan } = renderView();
    fireEvent.change(screen.getByRole("textbox", { name: /describe/i }), {
      target: { value: "rainy day jazz" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Jazz" }));
    fireEvent.click(screen.getByRole("button", { name: "Quiet / Reading" }));
    fireEvent.click(screen.getByRole("button", { name: "Chocolatey" }));
    fireEvent.change(screen.getByRole("combobox", { name: /time budget/i }), {
      target: { value: "90" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /bike/i }));
    await submit();
    expect(onPlan).toHaveBeenCalledWith({
      prompt: "rainy day jazz",
      moods: ["Jazz"],
      flavors: ["Fruity / floral", "Chocolatey"],
      timeBudget: 90,
      mode: "bike",
    });
  });
});

describe("AC 7.2 — visible step log", () => {
  it("reveals one tool step every 650 ms, in order", async () => {
    renderView();
    await submit();
    expect(logLines()).toHaveLength(1);
    expect(logLines()[0]).toHaveTextContent("getSeasonalCafes");
    expect(screen.queryByRole("article", { name: /itinerary/i })).toBeNull();

    act(() => vi.advanceTimersByTime(649));
    expect(logLines()).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(logLines()).toHaveLength(2);
    expect(logLines()[1]).toHaveTextContent("searchCafeReviews");
    act(() => vi.advanceTimersByTime(650));
    expect(logLines().map((li) => li.textContent)).toEqual([
      expect.stringContaining("getSeasonalCafes"),
      expect.stringContaining("searchCafeReviews"),
      expect.stringContaining("calculateRouteOrder"),
    ]);
    expect(
      screen.getByRole("article", { name: /itinerary/i })
    ).toBeInTheDocument();
  });

  it("shows every step at once under reduced motion", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
    renderView();
    await submit();
    expect(logLines()).toHaveLength(3);
    expect(
      screen.getByRole("article", { name: /itinerary/i })
    ).toBeInTheDocument();
  });
});

describe("AC 7.4 — itinerary card", () => {
  async function planned() {
    renderView();
    await submit();
    act(() => vi.advanceTimersByTime(1300));
    return screen.getByRole("article", { name: /itinerary/i });
  }

  it("shows total duration, distance, and the ordered stops with legs and citations", async () => {
    const card = await planned();
    expect(card).toHaveTextContent("55 min");
    expect(card).toHaveTextContent("1.2 km");
    const stops = within(card).getAllByRole("listitem");
    expect(stops).toHaveLength(2);
    expect(stops[0]).toHaveTextContent("01");
    expect(stops[0]).toHaveTextContent("Paper Lantern");
    expect(stops[0]).toHaveTextContent("Fruity pour-over and a quiet corner.");
    expect(stops[1]).toHaveTextContent("02");
    expect(stops[1]).toHaveTextContent("Quiet Quarter");
    expect(stops[1]).toHaveTextContent("1.2 km");
    expect(stops[1]).toHaveTextContent("Rated 4.3 / 5");
  });

  it("shows the concierge's narrative", async () => {
    const card = await planned();
    expect(card).toHaveTextContent(
      "Start slow at Paper Lantern, then wander east."
    );
  });

  it("links Show route on map to EXPLORE with the stops in order (AC 7.5)", async () => {
    const card = await planned();
    expect(
      within(card).getByRole("link", { name: /show route on map/i })
    ).toHaveAttribute("href", `/?route=${C1},${C2}`);
  });

  it("says so when the season has no live cafés to route", async () => {
    renderView({
      onPlan: vi.fn(async () => ({
        ...OK,
        itinerary: { ...OK.itinerary, stops: [], totalKm: 0, totalMinutes: 0 },
        narrative: null,
      })),
    });
    await submit();
    act(() => vi.advanceTimersByTime(1300));
    const card = screen.getByRole("article", { name: /itinerary/i });
    expect(card).toHaveTextContent(/no cafés/i);
    expect(within(card).queryByRole("link")).toBeNull();
  });
});

describe("planner — server results", () => {
  it("shows 400 field errors inline", async () => {
    renderView({
      onPlan: vi.fn(async () => ({
        status: 400 as const,
        fieldErrors: { timeBudget: "Pick 60, 90, 120 or 180 minutes." },
      })),
    });
    await submit();
    expect(
      screen.getByText("Pick 60, 90, 120 or 180 minutes.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("log")).toBeNull();
  });

  it("shows a form error for no active season or a 500", async () => {
    renderView({
      onPlan: vi.fn(async () => ({
        status: 500 as const,
        formError: "The concierge couldn't plan a route.",
      })),
    });
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The concierge couldn't plan a route."
    );
  });

  it("shows the 429 rate-limit message in the alert (Issue #31)", async () => {
    renderView({
      onPlan: vi.fn(async () => ({
        status: 429 as const,
        formError:
          "You've planned a lot of routes. Try again in about 4 minutes.",
      })),
    });
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Try again in about 4 minutes."
    );
    expect(screen.queryByRole("log")).toBeNull();
  });

  it("follows a 302 to sign-in", async () => {
    const { onRedirect } = renderView({
      onPlan: vi.fn(async () => ({
        status: 302 as const,
        location: "/sign-in?redirect_url=%2Fconcierge",
      })),
    });
    await submit();
    expect(onRedirect).toHaveBeenCalledWith(
      "/sign-in?redirect_url=%2Fconcierge"
    );
  });

  it("shows a form error when the action itself fails", async () => {
    renderView({
      onPlan: vi.fn(async () => {
        throw new Error("network");
      }),
    });
    await submit();
    expect(screen.getByRole("alert")).toHaveTextContent(/try again/i);
  });

  it("disables the button while planning", async () => {
    let resolve: (r: PlanRouteResult) => void = () => {};
    renderView({
      onPlan: vi.fn(() => new Promise<PlanRouteResult>((r) => (resolve = r))),
    });
    await submit();
    expect(screen.getByRole("button", { name: /planning/i })).toBeDisabled();
    await act(async () => resolve(OK));
    expect(
      screen.getByRole("button", { name: /plan my route/i })
    ).toBeEnabled();
  });
});
