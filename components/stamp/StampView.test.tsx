import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteReviewAction } from "@/app/stamp/actions";
import { StampView } from "@/components/stamp/StampView";
import { signInLocation } from "@/lib/auth/rbac";
import { MOCK_EXPLORER } from "@/lib/mocks/explore";
import { MOCK_STAMP_DATA, MOCK_SUMMER_SEASON } from "@/lib/mocks/stamp";
import type { ExplorerSession } from "@/lib/types/explore";

// The real action needs Clerk and Supabase; the archive only sees its result.
vi.mock("@/app/stamp/actions", () => ({ deleteReviewAction: vi.fn() }));
const deleteMock = vi.mocked(deleteReviewAction);

const nav = vi.hoisted(() => ({
  signOut: vi.fn(),
  refresh: vi.fn(),
  push: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: nav.signOut }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: nav.refresh, push: nav.push }),
}));

const redirect = vi.fn();

beforeEach(() => {
  deleteMock.mockReset();
  redirect.mockReset();
  nav.signOut.mockReset().mockResolvedValue(undefined);
  nav.refresh.mockReset();
  nav.push.mockReset();
});

function renderView(
  session: ExplorerSession | null = MOCK_EXPLORER,
  data = MOCK_STAMP_DATA
) {
  const user = userEvent.setup();
  render(<StampView data={data} session={session} onRedirect={redirect} />);
  return { user };
}

const stamp = (cafeId: string) => screen.getByTestId(`stamp-${cafeId}`);
const row = (reviewId: string) => screen.getByTestId(`review-${reviewId}`);
const results = () => screen.getByTestId("archive-count");

describe("STAMP view — masthead", () => {
  it("highlights STAMP and shows the live stamp counter", () => {
    renderView();
    expect(screen.getByRole("link", { name: "STAMP" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
  });

  it("reads SIGNED OUT for a visitor without a session", () => {
    renderView(null);
    expect(screen.getByText("SIGNED OUT")).toBeInTheDocument();
  });
});

describe("STAMP view — Coffee Passport (AC 6.1)", () => {
  it("renders the passport stamp book above the review archive", () => {
    renderView();
    const passport = screen.getByRole("heading", { name: "Coffee Passport" });
    const archive = screen.getByRole("heading", {
      name: "Community review archive",
    });
    expect(
      passport.compareDocumentPosition(archive) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("has one stamp per live café, earned ones stamped", () => {
    renderView();
    const stamps = screen.getAllByTestId(/^stamp-/);
    expect(stamps).toHaveLength(6);
    expect(
      stamps
        .filter((s) => s.dataset.stamped === "true")
        .map((s) => s.dataset.testid)
    ).toEqual(["stamp-cafe-paper-lantern", "stamp-cafe-fern-filter"]);
  });

  it("shows the earned stamp's date, own tasting note and ratings", () => {
    renderView();
    const lantern = within(stamp("cafe-paper-lantern"));
    expect(lantern.getByText("Paper Lantern Coffee")).toBeInTheDocument();
    expect(lantern.getByText(/Stamped Oct 4, 2026/)).toBeInTheDocument();
    expect(
      lantern.getByText(/Second visit for the Kenyan/)
    ).toBeInTheDocument();
    expect(lantern.getByText(/You ★ 4\.7/)).toBeInTheDocument();
  });

  it("leaves unstamped cafés grey with a link to check in there", () => {
    renderView();
    const rosehip = within(stamp("cafe-rosehip"));
    expect(rosehip.getByText("Not yet stamped")).toBeInTheDocument();
    expect(rosehip.getByRole("link", { name: /check in/i })).toHaveAttribute(
      "href",
      "/?cafe=cafe-rosehip"
    );
    expect(
      within(stamp("cafe-gilded-kettle")).getByText(/No ratings yet/)
    ).toBeInTheDocument();
  });

  it("shows raffle progress and the AC 5.6 status pill", () => {
    renderView();
    expect(
      screen.getByRole("progressbar", { name: /raffle/i })
    ).toHaveAttribute("aria-valuenow", "3");
    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Raffle entry unlocked"
    );
  });

  it("shows an empty passport when signed out", () => {
    renderView(null);
    expect(
      screen
        .getAllByTestId(/^stamp-/)
        .every((s) => s.dataset.stamped === "false")
    ).toBe(true);
    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Visit 3 more cafés to enter the draw"
    );
  });

  it("explains when no season is ACTIVE but still shows the archive", () => {
    renderView(MOCK_EXPLORER, { ...MOCK_STAMP_DATA, activeSeason: null });
    expect(screen.queryAllByTestId(/^stamp-/)).toHaveLength(0);
    expect(screen.getByText(/no season is running/i)).toBeInTheDocument();
    expect(results()).toHaveTextContent("11 results");
  });
});

describe("STAMP view — Community review archive (AC 6.1 / 6.2)", () => {
  it("offers one Season select with All seasons and each season's status", () => {
    renderView();
    const select = screen.getByRole("combobox", { name: "Season" });
    expect(
      within(select)
        .getAllByRole("option")
        .map((o) => o.textContent)
    ).toEqual([
      "All seasons",
      "Autumn Pour-Over Crawl · ACTIVE",
      "Summer Cold Brew Walk · ARCHIVED",
    ]);
    expect(results()).toHaveTextContent("11 results");
  });

  it("filters by season and updates the live count", async () => {
    const { user } = renderView();
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Season" }),
      MOCK_SUMMER_SEASON.id
    );
    expect(results()).toHaveTextContent("2 results");
    expect(
      screen.getAllByTestId(/^review-/).map((r) => r.dataset.testid)
    ).toEqual(["review-s-01", "review-s-02"]);
  });

  it("orders reviews newest first", () => {
    renderView();
    const ids = screen.getAllByTestId(/^review-/).map((r) => r.dataset.testid);
    expect(ids[0]).toBe("review-r-09");
    expect(ids.at(-1)).toBe("review-s-02");
  });

  it("shows café, season, date, note, tags, author and C/A/W scores", () => {
    renderView();
    const r = within(row("r-05"));
    expect(r.getByText("Rosehip Espresso Bar")).toBeInTheDocument();
    expect(r.getByText(/Autumn Pour-Over Crawl/)).toBeInTheDocument();
    expect(r.getByText(/Oct 8, 2026/)).toBeInTheDocument();
    expect(r.getByText(/Cardamom bun is the move/)).toBeInTheDocument();
    expect(r.getByText("pastry")).toBeInTheDocument();
    expect(r.getByText("Mika")).toBeInTheDocument();
    expect(
      r.getByLabelText("Coffee 4, ambiance 5, workspace 2")
    ).toHaveTextContent("C 4 · A 5 · W 2");
  });

  it("labels a retired café's review (retired)", () => {
    renderView();
    expect(within(row("r-04")).getByText("(retired)")).toBeInTheDocument();
    expect(
      within(row("r-05")).queryByText("(retired)")
    ).not.toBeInTheDocument();
  });

  it("marks the explorer's own reviews (you) and only they can be deleted", () => {
    renderView();
    expect(within(row("r-01")).getByText("Wren (you)")).toBeInTheDocument();
    expect(
      within(row("r-01")).getByRole("button", { name: /delete/i })
    ).toBeInTheDocument();
    expect(
      within(row("r-05")).queryByRole("button", { name: /delete/i })
    ).not.toBeInTheDocument();
  });

  it("shows no delete buttons when signed out", () => {
    renderView(null);
    expect(screen.queryAllByRole("button", { name: /delete/i })).toHaveLength(
      0
    );
  });
});

describe("STAMP view — deleting a review (AC 6.3 / 6.4)", () => {
  async function confirmDelete(
    user: ReturnType<typeof userEvent.setup>,
    reviewId: string
  ) {
    await user.click(
      within(row(reviewId)).getByRole("button", { name: /delete/i })
    );
    await user.click(
      within(row(reviewId)).getByRole("button", { name: "Yes, delete" })
    );
  }

  it("asks for confirmation and cancels without calling the server", async () => {
    const { user } = renderView();
    await user.click(
      within(row("r-03")).getByRole("button", { name: /delete/i })
    );
    await user.click(
      within(row("r-03")).getByRole("button", { name: "Cancel" })
    );
    expect(deleteMock).not.toHaveBeenCalled();
    expect(row("r-03")).toBeInTheDocument();
  });

  it("removes the review on 200 and recomputes stamps and eligibility", async () => {
    deleteMock.mockResolvedValue({
      status: 200,
      reviewId: "r-03",
      uniqueCafes: 2,
    });
    const { user } = renderView();
    await confirmDelete(user, "r-03");

    expect(deleteMock).toHaveBeenCalledWith({ reviewId: "r-03" });
    expect(screen.queryByTestId("review-r-03")).not.toBeInTheDocument();
    expect(results()).toHaveTextContent("10 results");
    // Fern & Filter had only this review: its stamp goes back to grey.
    expect(stamp("cafe-fern-filter").dataset.stamped).toBe("false");
    expect(screen.getByText("1/6 STAMPS")).toBeInTheDocument();
    expect(screen.getByTestId("raffle-status")).toHaveTextContent(
      "Visit 1 more café to enter the draw"
    );
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("keeps the review and shows the error on 403", async () => {
    deleteMock.mockResolvedValue({
      status: 403,
      formError: "You can only delete your own notes.",
    });
    const { user } = renderView();
    await confirmDelete(user, "r-03");

    expect(row("r-03")).toBeInTheDocument();
    expect(within(row("r-03")).getByRole("alert")).toHaveTextContent(
      "You can only delete your own notes."
    );
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
  });

  it("follows a 302 to Google sign-in", async () => {
    const location = signInLocation("/stamp");
    deleteMock.mockResolvedValue({ status: 302, location });
    const { user } = renderView();
    await confirmDelete(user, "r-03");
    expect(redirect).toHaveBeenCalledWith(location);
  });

  it("shows a generic error when the action throws", async () => {
    deleteMock.mockRejectedValue(new Error("network"));
    const { user } = renderView();
    await confirmDelete(user, "r-03");
    expect(within(row("r-03")).getByRole("alert")).toHaveTextContent(
      /something went wrong/i
    );
  });
});

describe("STAMP view — sign-out (AC 6.5)", () => {
  it("signs out through Clerk and reverts to SIGNED OUT", async () => {
    const { user } = renderView();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(nav.signOut).toHaveBeenCalled();
    expect(screen.getByText("SIGNED OUT")).toBeInTheDocument();
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("stays signed in and explains when sign-out fails", async () => {
    nav.signOut.mockRejectedValue(new Error("offline"));
    const { user } = renderView();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't sign out. Try again."
    );
    expect(screen.getByText("2/6 STAMPS")).toBeInTheDocument();
  });
});
