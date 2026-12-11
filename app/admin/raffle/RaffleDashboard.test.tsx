import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  RaffleDashboard,
  type RaffleDeskActions,
} from "@/app/admin/raffle/RaffleDashboard";
import type {
  DrawView,
  RaffleDashboard as Dashboard,
} from "@/app/admin/raffle/raffleActions";
import type { RaffleSeason } from "@/app/admin/raffle/raffle";
import { ADMIN_SEASONS, ACTIVE_SEASON } from "@/components/admin/fixtures";

const SEASON: RaffleSeason = {
  id: ACTIVE_SEASON.id,
  name: "Autumn Crawl",
  status: "ACTIVE",
  minCheckins: 3,
  winnerCount: 2,
  publicSeed: "AUTUMN-CRAWL-2026",
  raffleDrawnAt: null,
  poolSnapshot: [],
  winners: [],
};

const DASHBOARD: Dashboard = {
  season: SEASON,
  participants: [
    {
      userId: "u1",
      name: "Ada",
      totalReviews: 4,
      uniqueCafes: 3,
      repeatVisits: 1,
      status: { kind: "eligible" },
    },
    {
      userId: "u2",
      name: "Bo",
      totalReviews: 1,
      uniqueCafes: 1,
      repeatVisits: 0,
      status: { kind: "short", short: 2 },
    },
  ],
  published: null,
};

const DRAW: DrawView = {
  poolSize: 1,
  winnerCount: 2,
  tickets: [{ code: "BR-AUTUMN-CRAWL-001", userId: "u1", name: "Ada" }],
  notice:
    "Only 1 eligible participant for 2 prizes: the only eligible participant wins.",
};

function actions(over: Partial<RaffleDeskActions> = {}): RaffleDeskActions {
  return {
    previewRaffle: vi.fn().mockResolvedValue({ status: 200, draw: DRAW }),
    runRaffle: vi.fn(),
    verifyRaffle: vi.fn(),
    updateRaffleConfig: vi.fn(),
    ...over,
  };
}

function drawnDashboard(): Dashboard {
  return {
    season: {
      ...SEASON,
      raffleDrawnAt: "2026-12-10T18:30:00.000Z",
      poolSnapshot: ["u1"],
      winners: ["u1"],
    },
    participants: [
      {
        ...DASHBOARD.participants[0],
        status: { kind: "winner", ticket: "BR-AUTUMN-CRAWL-001" },
      },
      DASHBOARD.participants[1],
    ],
    published: DRAW,
  };
}

function renderDesk(dashboard: Dashboard | null, desk = actions()) {
  render(
    <RaffleDashboard
      seasons={ADMIN_SEASONS}
      dashboard={dashboard}
      actions={desk}
    />
  );
  return desk;
}

describe("RaffleDashboard participants (AC 3.1)", () => {
  it("shows reviews, unique cafés with repeat visits, and status", () => {
    renderDesk(DASHBOARD);
    const table = screen.getByRole("table", { name: "Participants" });
    const ada = within(table).getByRole("row", { name: /Ada/ });
    expect(ada).toHaveTextContent("4");
    expect(ada).toHaveTextContent("3");
    expect(ada).toHaveTextContent("1 repeat");
    expect(ada).toHaveTextContent("Eligible");
    expect(within(table).getByRole("row", { name: /Bo/ })).toHaveTextContent(
      "2 short"
    );
  });

  it("links each season by ?season= so the organizer can switch", () => {
    renderDesk(DASHBOARD);
    const nav = screen.getByRole("navigation", { name: "Raffle season" });
    for (const s of ADMIN_SEASONS) {
      expect(
        within(nav).getByRole("link", { name: new RegExp(s.name) })
      ).toHaveAttribute("href", `/admin/raffle?season=${s.id}`);
    }
  });

  it("explains an empty desk when there is no season", () => {
    renderDesk(null);
    expect(screen.getByText(/no season to draw yet/i)).toBeInTheDocument();
  });
});

describe("RaffleDashboard preview (AC 3.3, 3.7)", () => {
  it("previews without publishing and shows the short-pool notice", async () => {
    const desk = renderDesk(DASHBOARD);
    await userEvent.click(screen.getByRole("button", { name: "Preview draw" }));
    expect(desk.previewRaffle).toHaveBeenCalledWith(SEASON.id);
    const preview = screen.getByRole("region", { name: /preview/i });
    expect(preview).toHaveTextContent("Not published");
    expect(preview).toHaveTextContent("BR-AUTUMN-CRAWL-001");
    expect(preview).toHaveTextContent("the only eligible participant wins");
    expect(desk.runRaffle).not.toHaveBeenCalled();
  });
});

describe("RaffleDashboard run (AC 3.5, 3.6)", () => {
  it("publishes winner ticket stubs after Run transparent raffle", async () => {
    const desk = renderDesk(
      DASHBOARD,
      actions({
        runRaffle: vi
          .fn()
          .mockResolvedValue({ status: 200, dashboard: drawnDashboard() }),
      })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Run transparent raffle" })
    );
    expect(desk.runRaffle).toHaveBeenCalledWith(SEASON.id);
    const tickets = screen.getByRole("list", { name: "Winner tickets" });
    expect(within(tickets).getByText("BR-AUTUMN-CRAWL-001")).toBeVisible();
    expect(within(tickets).getByText("Ada")).toBeVisible();
  });

  it("shows a 409 banner and keeps the published result", async () => {
    renderDesk(
      DASHBOARD,
      actions({
        runRaffle: vi.fn().mockResolvedValue({
          status: 409,
          formError: "This raffle has already been drawn.",
        }),
      })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Run transparent raffle" })
    );
    expect(screen.getByRole("alert")).toHaveTextContent("409");
    expect(screen.getByRole("alert")).toHaveTextContent("already been drawn");
  });

  it("locks the config once drawn and shows the published tickets", () => {
    renderDesk(drawnDashboard());
    expect(screen.getByLabelText("Min check-ins")).toBeDisabled();
    expect(screen.getByLabelText("Winners")).toBeDisabled();
    expect(screen.getByLabelText("Public seed")).toBeDisabled();
    expect(screen.getByText(/drawn .*locked/i)).toBeInTheDocument();
    const tickets = screen.getByRole("list", { name: "Winner tickets" });
    expect(within(tickets).getByText("BR-AUTUMN-CRAWL-001")).toBeVisible();
  });
});

describe("RaffleDashboard verify (AC 3.8)", () => {
  it.each([
    [true, "✓", /verified/i],
    [false, "✗", /does not match/i],
  ])("shows %s as %s", async (verified, mark, text) => {
    renderDesk(
      drawnDashboard(),
      actions({
        verifyRaffle: vi.fn().mockResolvedValue({
          status: 200,
          drawn: true,
          verified,
          expected: DRAW.tickets,
        }),
      })
    );
    await userEvent.click(screen.getByRole("button", { name: "Verify draw" }));
    const box = screen.getByRole("region", { name: "Audit" });
    expect(box).toHaveTextContent(mark);
    expect(box).toHaveTextContent(text);
  });
});

describe("RaffleDashboard config (AC 3.2)", () => {
  it("saves the inputs and shows field errors on 400", async () => {
    const updateRaffleConfig = vi.fn().mockResolvedValue({
      status: 400,
      fieldErrors: {
        winnerCount: "Winners must be a whole number of at least 1.",
      },
    });
    renderDesk(DASHBOARD, actions({ updateRaffleConfig }));
    const winners = screen.getByLabelText("Winners");
    await userEvent.clear(winners);
    await userEvent.type(winners, "0");
    await userEvent.click(screen.getByRole("button", { name: "Save config" }));
    expect(updateRaffleConfig).toHaveBeenCalledWith(SEASON.id, {
      minCheckins: 3,
      winnerCount: 0,
      publicSeed: "AUTUMN-CRAWL-2026",
    });
    expect(
      screen.getByText("Winners must be a whole number of at least 1.")
    ).toBeVisible();
  });

  it("shows the 409 banner when the config is locked", async () => {
    renderDesk(
      DASHBOARD,
      actions({
        updateRaffleConfig: vi
          .fn()
          .mockResolvedValue({ status: 409, formError: "Locked." }),
      })
    );
    await userEvent.click(screen.getByRole("button", { name: "Save config" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Locked.");
  });
});
