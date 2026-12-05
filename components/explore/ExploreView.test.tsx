import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExploreView } from "@/components/explore/ExploreView";
import type { CityMapProps } from "@/components/map/types";
import { createReviewAction } from "@/app/actions/reviews";
import type { CreatedReview } from "@/components/dossier/checkIn";
import { signInLocation } from "@/lib/auth/rbac";
import {
  MOCK_EXPLORE_DATA,
  MOCK_EXPLORER,
  MOCK_SEASON,
} from "@/lib/mocks/explore";

// The real action needs Clerk and Supabase; the drawer only sees its result.
vi.mock("@/app/actions/reviews", () => ({ createReviewAction: vi.fn() }));
const submitMock = vi.mocked(createReviewAction);

// Sign-out goes through Clerk's client SDK, then refreshes the server session.
const clerk = vi.hoisted(() => ({ signOut: vi.fn(), refresh: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: clerk.signOut }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: clerk.refresh }),
}));

// Leaflet cannot render in jsdom. Swap the client map for a stub that honours
// the same CityMapProps contract: the real TagFilterBar plus one button per pin.
vi.mock("@/components/map/CityMapClient", async () => {
  const { TagFilterBar } = await import("@/components/map/TagFilterBar");
  function CityMapClient(props: CityMapProps) {
    return (
      <div>
        <TagFilterBar
          tags={props.tags}
          selectedTags={props.selectedTags}
          onToggleTag={props.onToggleTag}
          onClearTags={props.onClearTags}
        />
        {props.pins.map(({ cafe, stamped }) => (
          <button
            key={cafe.id}
            type="button"
            data-testid={`pin-${cafe.id}`}
            data-stamped={String(stamped)}
            data-highlighted={String(props.highlightId === cafe.id)}
            onMouseEnter={() => props.onHover(cafe.id)}
            onMouseLeave={() => props.onHover(null)}
            onClick={() => props.onSelect(cafe.id)}
          >
            {cafe.name}
          </button>
        ))}
      </div>
    );
  }
  return { CityMapClient };
});

const LIVE_IDS = [
  "cafe-paper-lantern",
  "cafe-rosehip",
  "cafe-fern-filter",
  "cafe-ochre-hour",
  "cafe-little-atlas",
  "cafe-gilded-kettle",
];

const scrollSpy = vi.fn();

beforeEach(() => {
  scrollSpy.mockClear();
  clerk.signOut.mockReset().mockResolvedValue(undefined);
  clerk.refresh.mockReset();
  Element.prototype.scrollIntoView = scrollSpy;
});

function renderSignedIn() {
  return render(
    <ExploreView data={MOCK_EXPLORE_DATA} session={MOCK_EXPLORER} />
  );
}

const storefront = (id: string) => screen.getByTestId(`storefront-${id}`);
const pin = (id: string) => screen.queryByTestId(`pin-${id}`);
const card = (id: string) => screen.queryByTestId(`card-${id}`);

describe("AC 4.1 — masthead navigation and stamp counter", () => {
  it("highlights EXPLORE and shows X/Y STAMPS when signed in", () => {
    renderSignedIn();
    const nav = screen.getByRole("navigation", { name: /explorer/i });
    expect(within(nav).getByText("EXPLORE")).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(within(nav).getByText("STAMP")).not.toHaveAttribute("aria-current");
    expect(within(nav).getByText("CONCIERGE")).toBeInTheDocument();
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
  });

  it("shows SIGNED OUT and renders every stop locked when signed out", () => {
    render(<ExploreView data={MOCK_EXPLORE_DATA} session={null} />);
    expect(screen.getByText("SIGNED OUT")).toBeInTheDocument();
    for (const id of LIVE_IDS) {
      expect(storefront(id)).toHaveAccessibleName(/not stamped$/);
      expect(pin(id)).toHaveAttribute("data-stamped", "false");
      expect(
        within(card(id)!).getByText("Unstamped — click to check in")
      ).toBeInTheDocument();
    }
  });
});

describe("AC 4.2 / 4.4 — streetscape, season header, and progress", () => {
  it("renders one storefront per live café (soft-deleted omitted)", () => {
    renderSignedIn();
    const street = screen.getByRole("region", { name: "Streetscape" });
    expect(within(street).getAllByRole("button")).toHaveLength(6);
    expect(screen.queryByTestId("storefront-cafe-marigold")).toBeNull();
    expect(storefront("cafe-paper-lantern")).toHaveAccessibleName(
      "Stop 01, Paper Lantern Coffee, stamped"
    );
    expect(storefront("cafe-rosehip")).toHaveAccessibleName(
      "Stop 02, Rosehip Espresso Bar, not stamped"
    );
  });

  it("shows the season title and raffle progress by unique cafés (AC 3.1)", () => {
    renderSignedIn();
    expect(
      screen.getByRole("heading", { name: "Autumn Pour-Over Crawl" })
    ).toBeInTheDocument();
    // Wren reviewed 3 unique cafés, one since retired: eligible, so 3 / 3,
    // while the stamp counter still shows only the 2 live stamps.
    const bar = screen.getByRole("progressbar", { name: /raffle/i });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "3");
    expect(
      screen.getByText("3 / 3 cafés visited to unlock raffle entry")
    ).toBeInTheDocument();
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
  });
});

describe("AC 4.5 — multi-tag AND filter", () => {
  it("hides non-matching pins and cards, dims storefronts, and All resets", async () => {
    const user = userEvent.setup();
    renderSignedIn();

    await user.click(screen.getByRole("button", { name: "quiet" }));
    await user.click(screen.getByRole("button", { name: "wifi" }));
    expect(screen.getByRole("button", { name: "quiet" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    const matching = ["cafe-paper-lantern", "cafe-little-atlas"];
    for (const id of LIVE_IDS) {
      const hit = matching.includes(id);
      expect(Boolean(pin(id))).toBe(hit);
      expect(Boolean(card(id))).toBe(hit);
      // Storefronts stay on the street but dim when filtered out.
      expect(storefront(id)).toHaveStyle({ opacity: hit ? "1" : "0.38" });
    }

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    for (const id of LIVE_IDS) {
      expect(pin(id)).not.toBeNull();
      expect(card(id)).not.toBeNull();
      expect(storefront(id)).toHaveStyle({ opacity: "1" });
    }
  });
});

describe("AC 4.6 — stamped vs unstamped styling", () => {
  it("badges stamped cards and slots unstamped cards", () => {
    renderSignedIn();
    expect(
      within(card("cafe-paper-lantern")!).getByText("✓ STAMPED")
    ).toBeInTheDocument();
    expect(pin("cafe-paper-lantern")).toHaveAttribute("data-stamped", "true");
    expect(
      within(card("cafe-rosehip")!).getByText("Unstamped — click to check in")
    ).toBeInTheDocument();
    expect(within(card("cafe-rosehip")!).queryByText("✓ STAMPED")).toBeNull();
  });
});

describe("AC 4.7 — three-way synchronised highlight", () => {
  const expectHighlighted = (id: string) => {
    expect(storefront(id)).toHaveAttribute("data-highlighted", "true");
    expect(pin(id)).toHaveAttribute("data-highlighted", "true");
    expect(card(id)).toHaveAttribute("data-highlighted", "true");
  };

  it("syncs hover from storefront, pin, and card focus; leaving clears", async () => {
    const user = userEvent.setup();
    renderSignedIn();

    await user.hover(storefront("cafe-fern-filter"));
    expectHighlighted("cafe-fern-filter");

    await user.unhover(storefront("cafe-fern-filter"));
    await user.hover(pin("cafe-ochre-hour")!);
    expectHighlighted("cafe-ochre-hour");
    expect(storefront("cafe-fern-filter")).toHaveAttribute(
      "data-highlighted",
      "false"
    );

    await user.unhover(pin("cafe-ochre-hour")!);
    act(() => card("cafe-rosehip")!.focus());
    expectHighlighted("cafe-rosehip");

    act(() => card("cafe-rosehip")!.blur());
    for (const id of LIVE_IDS) {
      expect(card(id)).toHaveAttribute("data-highlighted", "false");
    }
  });

  it("clicking a pin scrolls its card into view and opens the drawer", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(pin("cafe-little-atlas")!);
    expect(scrollSpy.mock.contexts).toContain(card("cafe-little-atlas"));
    expect(
      screen.getByRole("dialog", { name: "Little Atlas Roasters" })
    ).toBeInTheDocument();
  });

  it("clicking a card or storefront opens the drawer", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-rosehip")!);
    expect(
      screen.getByRole("dialog", { name: "Rosehip Espresso Bar" })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close dossier" }));
    await user.click(storefront("cafe-ochre-hour"));
    expect(
      screen.getByRole("dialog", { name: "Ochre Hour" })
    ).toBeInTheDocument();
  });
});

describe("AC 4.8 — Café Dossier drawer", () => {
  it("shows No ratings yet (never NaN) for a café with zero reviews", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-gilded-kettle")!);
    const dialog = screen.getByRole("dialog", { name: "The Gilded Kettle" });
    expect(within(dialog).getByText("No ratings yet")).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/NaN/);
    expect(within(dialog).queryAllByRole("progressbar")).toHaveLength(0);
  });

  it("shows the average, criterion bars, notes, and safe Maps links", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-paper-lantern")!);
    const dialog = screen.getByRole("dialog", { name: "Paper Lantern Coffee" });

    // (5+5+4)/3 and (4+5+5)/3 → 4.7
    expect(within(dialog).getByText("4.7")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("progressbar")).toHaveLength(3);
    expect(within(dialog).getByText(/jasmine and peach/)).toBeInTheDocument();

    for (const name of [/google maps/i, /apple maps/i]) {
      const link = within(dialog).getByRole("link", { name });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-rosehip")!);
    expect(
      screen.getByRole("dialog", { name: "Rosehip Espresso Bar" })
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("traps Tab / Shift+Tab inside the open drawer and restores focus on close", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    const trigger = card("cafe-paper-lantern")!;
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Paper Lantern Coffee" });
    const close = within(dialog).getByRole("button", { name: "Close dossier" });
    // The check-in form (Issue #7) is now the drawer's last section.
    const submit = within(dialog).getByRole("button", {
      name: "Stamp this café",
    });

    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(submit).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });
});

describe("AC 7.5 handoff — concierge route overlay", () => {
  it("highlights the overlay's first stop across storefront, pin, and card", () => {
    render(
      <ExploreView
        data={MOCK_EXPLORE_DATA}
        session={MOCK_EXPLORER}
        routeOverlay={{
          points: [
            { lat: 49.26, lng: -123.1 },
            { lat: 49.27, lng: -123.11 },
          ],
          highlightCafeId: "cafe-ochre-hour",
        }}
      />
    );
    for (const el of [
      storefront("cafe-ochre-hour"),
      pin("cafe-ochre-hour"),
      card("cafe-ochre-hour"),
    ]) {
      expect(el).toHaveAttribute("data-highlighted", "true");
    }
    expect(storefront("cafe-rosehip")).toHaveAttribute(
      "data-highlighted",
      "false"
    );
  });
});

describe("AC 7.5 handoff — Concierge route plotted banner", () => {
  const ROUTE = {
    points: [
      { lat: 49.26, lng: -123.1 },
      { lat: 49.27, lng: -123.11 },
      { lat: 49.28, lng: -123.12 },
    ],
    highlightCafeId: "cafe-ochre-hour",
  };

  it("announces the plotted route and its stop count", () => {
    render(
      <ExploreView
        data={MOCK_EXPLORE_DATA}
        session={MOCK_EXPLORER}
        routeOverlay={ROUTE}
      />
    );
    const banner = screen.getByRole("status", { name: /concierge route/i });
    expect(banner).toHaveTextContent("Concierge route plotted");
    expect(banner).toHaveTextContent("3 stops");
  });

  it("can be dismissed, leaving the route highlighted", async () => {
    const user = userEvent.setup();
    render(
      <ExploreView
        data={MOCK_EXPLORE_DATA}
        session={MOCK_EXPLORER}
        routeOverlay={ROUTE}
      />
    );
    await user.click(
      screen.getByRole("button", { name: /dismiss concierge route/i })
    );
    expect(screen.queryByText("Concierge route plotted")).toBeNull();
    expect(storefront("cafe-ochre-hour")).toHaveAttribute(
      "data-highlighted",
      "true"
    );
  });

  it("is not shown without a route", () => {
    renderSignedIn();
    expect(screen.queryByText("Concierge route plotted")).toBeNull();
  });
});

describe("Issue #7 — drawer check-in wired to createReview", () => {
  const NOTE = "Velvety cortado and a slow jazz record on.";

  function created(cafeId: string, firstStamp: boolean): CreatedReview {
    return {
      status: 201,
      firstStamp,
      uniqueCafes: 4,
      review: {
        id: `review-new-${cafeId}`,
        userId: MOCK_EXPLORER.userId,
        cafeId,
        seasonId: MOCK_SEASON.id,
        coffeeQuality: 5,
        ambiance: 5,
        workspaceFriendliness: 5,
        note: NOTE,
        createdAt: "2026-12-01T20:00:00.000Z",
        authorName: MOCK_EXPLORER.displayName,
      },
    };
  }

  async function checkIn(
    user: ReturnType<typeof userEvent.setup>,
    dialog: HTMLElement
  ) {
    const d = within(dialog);
    for (const name of [
      "Coffee quality",
      "Ambiance",
      "Workspace friendliness",
    ]) {
      await user.click(
        within(d.getByRole("radiogroup", { name })).getByRole("radio", {
          name: "5",
        })
      );
    }
    await user.type(d.getByLabelText("Tasting note"), NOTE);
    await user.click(d.getByRole("button", { name: "Stamp this café" }));
  }

  beforeEach(() => {
    submitMock.mockReset();
  });

  it("stamps the café across storefront, pin, card, and counter on a first check-in (AC 5.3 / 5.4)", async () => {
    submitMock.mockResolvedValue(created("cafe-rosehip", true));
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-rosehip")!);
    const dialog = screen.getByRole("dialog", {
      name: "Rosehip Espresso Bar",
    });
    await checkIn(user, dialog);

    expect(submitMock).toHaveBeenCalledWith(
      expect.objectContaining({ cafeId: "cafe-rosehip", note: NOTE })
    );
    expect(await within(dialog).findByTestId("stamp-unlock")).toBeVisible();
    expect(screen.getByText("3/6 STAMPS")).toBeInTheDocument();
    expect(storefront("cafe-rosehip")).toHaveAccessibleName(
      "Stop 02, Rosehip Espresso Bar, stamped"
    );
    expect(pin("cafe-rosehip")).toHaveAttribute("data-stamped", "true");
    expect(within(card("cafe-rosehip")!).getByText("✓ STAMPED")).toBeVisible();
    // The drawer header and community notes pick up the new review too.
    expect(within(dialog).getByText(/STOP 02 · STAMPED/)).toBeInTheDocument();
    expect(within(dialog).getByText(`“${NOTE}”`)).toBeInTheDocument();
  });

  it("saves a repeat review without adding a stamp (AC 5.5)", async () => {
    submitMock.mockResolvedValue(created("cafe-paper-lantern", false));
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-paper-lantern")!);
    const dialog = screen.getByRole("dialog", {
      name: "Paper Lantern Coffee",
    });
    await checkIn(user, dialog);

    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      /already stamped/
    );
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
  });

  it("leaves every view unstamped when createReview rejects the check-in", async () => {
    submitMock.mockResolvedValue({
      status: 400,
      fieldErrors: {},
      formError: "This café isn't open for check-ins this season.",
    });
    const user = userEvent.setup();
    renderSignedIn();
    await user.click(card("cafe-rosehip")!);
    const dialog = screen.getByRole("dialog", {
      name: "Rosehip Espresso Bar",
    });
    await checkIn(user, dialog);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This café isn't open for check-ins this season."
    );
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
    expect(pin("cafe-rosehip")).toHaveAttribute("data-stamped", "false");
  });

  it("shows signed-out visitors a Google sign-in link back to the café (AC 5.1)", async () => {
    const user = userEvent.setup();
    render(<ExploreView data={MOCK_EXPLORE_DATA} session={null} />);
    await user.click(card("cafe-rosehip")!);
    const dialog = screen.getByRole("dialog", {
      name: "Rosehip Espresso Bar",
    });

    expect(
      within(dialog).getByRole("link", { name: /sign in with google/i })
    ).toHaveAttribute("href", signInLocation("/?cafe=cafe-rosehip"));
    expect(
      within(dialog).queryByLabelText("Tasting note")
    ).not.toBeInTheDocument();
  });

  it("reopens the café's drawer after sign-in via ?cafe= (AC 5.1)", () => {
    render(
      <ExploreView
        data={MOCK_EXPLORE_DATA}
        session={MOCK_EXPLORER}
        initialCafeId="cafe-fern-filter"
      />
    );
    expect(
      screen.getByRole("dialog", { name: "Fern & Filter" })
    ).toBeInTheDocument();
  });

  it("ignores an unknown or retired ?cafe= id", () => {
    render(
      <ExploreView
        data={MOCK_EXPLORE_DATA}
        session={MOCK_EXPLORER}
        initialCafeId="cafe-marigold"
      />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // The default fixture is already at 3 / 3, so raise the bar to watch it move.
  function renderWithMin(minCheckins: number) {
    render(
      <ExploreView
        data={{
          ...MOCK_EXPLORE_DATA,
          season: { ...MOCK_EXPLORE_DATA.season, minCheckins },
        }}
        session={MOCK_EXPLORER}
      />
    );
    return screen.getByRole("progressbar", { name: /raffle/i });
  }

  async function checkInAt(cafeId: string, name: string) {
    const user = userEvent.setup();
    await user.click(card(cafeId)!);
    await checkIn(user, screen.getByRole("dialog", { name }));
    return screen.getByRole("dialog", { name });
  }

  it("advances the raffle progress bar on a first check-in (AC 5.3)", async () => {
    submitMock.mockResolvedValue(created("cafe-rosehip", true));
    const bar = renderWithMin(5);
    expect(bar).toHaveAttribute("aria-valuenow", "3");

    const dialog = await checkInAt("cafe-rosehip", "Rosehip Espresso Bar");
    await within(dialog).findByTestId("stamp-unlock");

    expect(bar).toHaveAttribute("aria-valuenow", "4");
    expect(bar).toHaveAttribute("aria-valuemax", "5");
    expect(bar.firstElementChild).toHaveStyle({ width: "80%" });
    expect(bar.firstElementChild).toHaveClass("bg-mustard");
    expect(
      screen.getByText("4 / 5 cafés visited to unlock raffle entry")
    ).toBeInTheDocument();
  });

  it("leaves the progress bar alone on a repeat review (AC 5.5)", async () => {
    submitMock.mockResolvedValue(created("cafe-paper-lantern", false));
    const bar = renderWithMin(5);

    const dialog = await checkInAt(
      "cafe-paper-lantern",
      "Paper Lantern Coffee"
    );
    await within(dialog).findByRole("status");

    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar.firstElementChild).toHaveStyle({ width: "60%" });
    expect(
      screen.getByText("3 / 5 cafés visited to unlock raffle entry")
    ).toBeInTheDocument();
  });

  it("turns the bar sage when the check-in reaches min_checkins", async () => {
    submitMock.mockResolvedValue(created("cafe-rosehip", true));
    const bar = renderWithMin(4);
    expect(bar.firstElementChild).toHaveClass("bg-mustard");

    const dialog = await checkInAt("cafe-rosehip", "Rosehip Espresso Bar");
    await within(dialog).findByTestId("stamp-unlock");

    expect(bar).toHaveAttribute("aria-valuenow", "4");
    expect(bar.firstElementChild).toHaveStyle({ width: "100%" });
    expect(bar.firstElementChild).toHaveClass("bg-sage");
  });

  it("updates the raffle status pill on a first check-in (AC 5.3 / 5.6)", async () => {
    submitMock.mockResolvedValue(created("cafe-rosehip", true));
    renderWithMin(5);
    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Visit 2 more cafés to enter the draw"
    );

    const dialog = await checkInAt("cafe-rosehip", "Rosehip Espresso Bar");
    await within(dialog).findByTestId("stamp-unlock");

    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Visit 1 more café to enter the draw"
    );
  });

  it("unlocks raffle entry in the pill when the check-in reaches min_checkins (AC 5.6)", async () => {
    submitMock.mockResolvedValue(created("cafe-rosehip", true));
    renderWithMin(4);

    const dialog = await checkInAt("cafe-rosehip", "Rosehip Espresso Bar");
    await within(dialog).findByTestId("stamp-unlock");

    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Raffle entry unlocked"
    );
  });
});

describe("AC 5.6 — raffle status pill in the season header", () => {
  const pill = () => screen.getByTestId("raffle-status");
  const drawnSeason = (winners: string[]) => ({
    ...MOCK_EXPLORE_DATA,
    season: {
      ...MOCK_EXPLORE_DATA.season,
      raffleDrawnAt: "2026-12-20T03:00:00Z",
      winners,
    },
  });

  it("reads Raffle entry unlocked for an eligible explorer", () => {
    renderSignedIn();
    expect(pill()).toHaveTextContent("Raffle entry unlocked");
  });

  it("asks signed-out visitors to visit every café", () => {
    render(<ExploreView data={MOCK_EXPLORE_DATA} session={null} />);
    expect(pill()).toHaveTextContent("Visit 3 more cafés to enter the draw");
  });

  it("shows the draw date once the raffle is drawn", () => {
    render(
      <ExploreView data={drawnSeason(["u-other"])} session={MOCK_EXPLORER} />
    );
    expect(pill()).toHaveTextContent("Raffle drawn Dec 19, 2026");
  });

  it("congratulates a winner", () => {
    render(
      <ExploreView
        data={drawnSeason([MOCK_EXPLORER.userId])}
        session={MOCK_EXPLORER}
      />
    );
    expect(pill()).toHaveTextContent("You won this season's raffle");
  });
});

describe("AC 6.5 — sign-out", () => {
  const signOutButton = () => screen.getByRole("button", { name: "Sign out" });

  it("signs out through Clerk and reverts every view to SIGNED OUT grayscale", async () => {
    const user = userEvent.setup();
    renderSignedIn();
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();

    await user.click(signOutButton());

    expect(clerk.signOut).toHaveBeenCalledTimes(1);
    expect(clerk.refresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("SIGNED OUT")).toBeInTheDocument();
    for (const id of LIVE_IDS) {
      expect(storefront(id)).toHaveAccessibleName(/not stamped$/);
      expect(pin(id)).toHaveAttribute("data-stamped", "false");
      expect(
        within(card(id)!).getByText("Unstamped — click to check in")
      ).toBeInTheDocument();
    }
    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Visit 3 more cafés to enter the draw"
    );
    expect(
      screen.queryByRole("button", { name: "Sign out" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      signInLocation("/")
    );
  });

  it("drops the drawer's check-in form after sign-out", async () => {
    const user = userEvent.setup();
    render(
      <ExploreView
        data={MOCK_EXPLORE_DATA}
        session={MOCK_EXPLORER}
        initialCafeId="cafe-rosehip"
      />
    );
    const dialog = screen.getByRole("dialog", {
      name: "Rosehip Espresso Bar",
    });
    expect(within(dialog).getByLabelText("Tasting note")).toBeInTheDocument();

    await user.click(signOutButton());

    expect(
      await within(dialog).findByRole("link", { name: /sign in with google/i })
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByLabelText("Tasting note")
    ).not.toBeInTheDocument();
  });

  it("stays signed in and reports the failure when Clerk rejects", async () => {
    clerk.signOut.mockRejectedValue(new Error("network down"));
    const user = userEvent.setup();
    renderSignedIn();

    await user.click(signOutButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't sign out. Try again."
    );
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
    expect(clerk.refresh).not.toHaveBeenCalled();
  });

  it("offers a Sign in link instead of Sign out when signed out", () => {
    render(<ExploreView data={MOCK_EXPLORE_DATA} session={null} />);
    expect(
      screen.queryByRole("button", { name: "Sign out" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      signInLocation("/")
    );
  });
});
