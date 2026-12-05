import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminMapProps } from "@/components/admin/AdminMap";
import {
  CafesAdmin,
  type CafesAdminProps,
} from "@/components/admin/CafesAdmin";
import type { AdminActions } from "@/components/admin/contracts";
import {
  ACTIVE_SEASON,
  ADMIN_SEASONS,
  ARCHIVED_SEASON,
  DRAFT_SEASON,
  MANAGED_CAFES,
} from "@/components/admin/fixtures";
import { ACTIONS_PENDING_MESSAGE } from "@/components/admin/pendingActions";
import type { Cafe } from "@/lib/types/explore";

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  mapProps: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
// Leaflet needs a real browser; this stand-in exposes the same callbacks.
vi.mock("@/components/admin/AdminMapClient", () => ({
  AdminMapClient: (props: AdminMapProps) => {
    mocks.mapProps(props);
    return (
      <div data-testid="admin-map">
        <button
          type="button"
          onClick={() => props.onMapClick({ lat: 49.282736, lng: -123.120738 })}
        >
          fake map click
        </button>
        {props.pins.map((pin) => (
          <button
            key={pin.cafe.id}
            type="button"
            onClick={() => props.onSelectCafe(pin.cafe.id)}
          >
            pin {pin.cafe.name}
          </button>
        ))}
      </div>
    );
  },
}));

const FERN = MANAGED_CAFES.find((c) => c.id === "cafe-fern")!;
const MARIGOLD = MANAGED_CAFES.find((c) => c.id === "cafe-marigold")!;

const cafeById = (id: string) => MANAGED_CAFES.find((c) => c.id === id)!;

function stubActions() {
  return {
    createSeason: vi.fn<AdminActions["createSeason"]>(async (input) => ({
      status: 201,
      season: { ...DRAFT_SEASON, ...input, id: "season-new" },
    })),
    setActiveSeason: vi.fn<AdminActions["setActiveSeason"]>(
      async (seasonId) => ({
        status: 200,
        season: {
          ...ADMIN_SEASONS.find((s) => s.id === seasonId)!,
          status: "ACTIVE",
        },
      })
    ),
    createCafe: vi.fn<AdminActions["createCafe"]>(async (seasonId, input) => ({
      status: 201,
      cafe: {
        ...input,
        id: "cafe-new",
        seasonId,
        sortOrder: 5,
        deletedAt: null,
      } satisfies Cafe,
    })),
    updateCafe: vi.fn<AdminActions["updateCafe"]>(async (cafeId, input) => ({
      status: 200,
      cafe: { ...cafeById(cafeId), ...input },
    })),
    softDeleteCafe: vi.fn<AdminActions["softDeleteCafe"]>(async (cafeId) => ({
      status: 200,
      cafe: { ...cafeById(cafeId), deletedAt: "2026-12-04T18:00:00Z" },
    })),
    restoreCafe: vi.fn<AdminActions["restoreCafe"]>(async (cafeId) => ({
      status: 200,
      cafe: { ...cafeById(cafeId), deletedAt: null },
    })),
  } satisfies AdminActions;
}

function renderAdmin(props: Partial<CafesAdminProps> = {}) {
  const user = userEvent.setup();
  const actions = stubActions();
  render(
    <CafesAdmin
      seasons={ADMIN_SEASONS}
      managedSeasonId={ACTIVE_SEASON.id}
      cafes={MANAGED_CAFES}
      actions={actions}
      {...props}
    />
  );
  return { user, actions };
}

const seasonRow = (id: string) =>
  within(screen.getByTestId(`season-row-${id}`));
const cafeRow = (id: string) => within(screen.getByTestId(`cafe-row-${id}`));
const lastMapProps = () =>
  mocks.mapProps.mock.calls.at(-1)![0] as AdminMapProps;
const field = (label: RegExp) => screen.getByLabelText(label);
const toastStatus = () => screen.findByTestId("toast-status");
const saveCafe = (user: UserEvent) =>
  user.click(screen.getByRole("button", { name: /save café/i }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("CafesAdmin layout", () => {
  it("shows the organizer masthead with CAFÉS active and the live stop count", () => {
    renderAdmin();
    const nav = screen.getByRole("navigation", { name: /organizer sections/i });
    expect(
      within(nav).getByRole("link", { current: "page" })
    ).toHaveTextContent("CAFÉS");
    expect(screen.getByText("3 CURATED STOPS")).toBeInTheDocument();
  });

  it("names the managed season", () => {
    renderAdmin();
    expect(
      screen.getByRole("heading", { name: new RegExp(ACTIVE_SEASON.name) })
    ).toBeInTheDocument();
  });

  it("with no seasons, offers only + New seasonal theme", () => {
    renderAdmin({ seasons: [], managedSeasonId: null, cafes: [] });
    expect(screen.getByText(/no seasons yet/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "+ New seasonal theme" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("admin-map")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /save café/i })
    ).not.toBeInTheDocument();
  });
});

describe("CafesAdmin seasons (AC 1.5–1.7, ?season=<id>)", () => {
  it("marks the managed season and disables its Manage button", () => {
    renderAdmin();
    expect(
      screen.getByTestId(`season-row-${ACTIVE_SEASON.id}`)
    ).toHaveAttribute("aria-current", "true");
    expect(
      seasonRow(ACTIVE_SEASON.id).getByRole("button", { name: /manage/i })
    ).toBeDisabled();
  });

  it("Manage switches ?season=<id>", async () => {
    const { user } = renderAdmin();
    await user.click(
      seasonRow(ARCHIVED_SEASON.id).getByRole("button", { name: /manage/i })
    );
    expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith(
      `/admin/cafes?season=${ARCHIVED_SEASON.id}`
    );
  });

  it("Set active activates the row and archives the previous ACTIVE season (AC 1.6)", async () => {
    const { user, actions } = renderAdmin();
    await user.click(
      seasonRow(DRAFT_SEASON.id).getByRole("button", { name: /set active/i })
    );

    expect(actions.setActiveSeason).toHaveBeenCalledExactlyOnceWith(
      DRAFT_SEASON.id
    );
    await waitFor(() =>
      expect(seasonRow(DRAFT_SEASON.id).getByText("ACTIVE")).toBeInTheDocument()
    );
    expect(
      seasonRow(ACTIVE_SEASON.id).getByText("ARCHIVED")
    ).toBeInTheDocument();
    expect(
      seasonRow(ARCHIVED_SEASON.id).getByText("ARCHIVED")
    ).toBeInTheDocument();
    expect(await toastStatus()).toHaveTextContent("200");
  });

  it("leaves every status alone and toasts the error when Set active fails", async () => {
    const { user, actions } = renderAdmin();
    actions.setActiveSeason.mockResolvedValue({
      status: 403,
      formError: "Only organizers can activate a season.",
    });
    await user.click(
      seasonRow(DRAFT_SEASON.id).getByRole("button", { name: /set active/i })
    );

    expect(await toastStatus()).toHaveTextContent("403");
    expect(
      screen.getByText("Only organizers can activate a season.")
    ).toBeInTheDocument();
    expect(seasonRow(DRAFT_SEASON.id).getByText("DRAFT")).toBeInTheDocument();
    expect(seasonRow(ACTIVE_SEASON.id).getByText("ACTIVE")).toBeInTheDocument();
  });

  it("a created season is listed as DRAFT and becomes the managed season (AC 1.5)", async () => {
    const { user, actions } = renderAdmin();
    await user.click(
      screen.getByRole("button", { name: "+ New seasonal theme" })
    );
    await user.type(field(/season name/i), "Spring Matcha Mile");
    await user.click(screen.getByRole("button", { name: /create season/i }));

    expect(actions.createSeason).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith(
        "/admin/cafes?season=season-new"
      )
    );
    expect(seasonRow("season-new").getByText("DRAFT")).toBeInTheDocument();
    expect(
      seasonRow("season-new").getByText("Spring Matcha Mile")
    ).toBeInTheDocument();
  });
});

describe("CafesAdmin map (AC 2.1, 2.8)", () => {
  it("pins live cafés only, in stop order", () => {
    renderAdmin();
    const { pins } = lastMapProps();
    expect(pins.map((p) => p.cafe.id)).toEqual([
      "cafe-lantern",
      "cafe-fern",
      "cafe-rosehip",
    ]);
    expect(pins.map((p) => p.index)).toEqual([0, 1, 2]);
  });

  it("a map click fills the form to 4 decimals and draws the draft", async () => {
    const { user } = renderAdmin();
    await user.click(screen.getByRole("button", { name: "fake map click" }));

    expect(field(/latitude/i)).toHaveValue("49.2827");
    expect(field(/longitude/i)).toHaveValue("-123.1207");
    expect(lastMapProps().draft).toEqual({
      latitude: 49.2827,
      longitude: -123.1207,
    });
  });

  it("clicking a pin loads that café into the form", async () => {
    const { user } = renderAdmin();
    await user.click(screen.getByRole("button", { name: `pin ${FERN.name}` }));

    expect(screen.getByRole("heading", { name: /edit café/i })).toBeVisible();
    expect(field(/^name/i)).toHaveValue(FERN.name);
    expect(lastMapProps().selectedCafeId).toBe(FERN.id);
    expect(screen.getByTestId(`cafe-row-${FERN.id}`)).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
});

describe("CafesAdmin cafés (AC 2.2–2.7)", () => {
  it("creates a café on the managed season and lists it", async () => {
    const { user, actions } = renderAdmin();
    await user.click(screen.getByRole("button", { name: "fake map click" }));
    await user.type(field(/^name/i), "Ochre Hour");
    await user.type(field(/address/i), "88 Main St");
    await user.click(screen.getByRole("button", { name: "Pour-over" }));
    await saveCafe(user);

    expect(actions.createCafe).toHaveBeenCalledExactlyOnceWith(
      ACTIVE_SEASON.id,
      {
        name: "Ochre Hour",
        address: "88 Main St",
        latitude: 49.2827,
        longitude: -123.1207,
        tags: ["Pour-over"],
      }
    );
    expect(await toastStatus()).toHaveTextContent("201");
    expect(cafeRow("cafe-new").getByText("Ochre Hour")).toBeInTheDocument();
    expect(cafeRow("cafe-new").getByText("04")).toBeInTheDocument();
    expect(lastMapProps().draft).toBeNull();
  });

  it("edits a café from the table with updateCafe", async () => {
    const { user, actions } = renderAdmin();
    await user.click(cafeRow(FERN.id).getByRole("button", { name: /edit/i }));
    await user.clear(field(/^name/i));
    await user.type(field(/^name/i), "Fern Annex");
    await saveCafe(user);

    expect(actions.updateCafe).toHaveBeenCalledExactlyOnceWith(
      FERN.id,
      expect.objectContaining({ name: "Fern Annex" })
    );
    expect(actions.createCafe).not.toHaveBeenCalled();
    expect(await toastStatus()).toHaveTextContent("200");
    expect(cafeRow(FERN.id).getByText("Fern Annex")).toBeInTheDocument();
  });

  it("Remove soft-deletes: the row offers Restore and the pin disappears (AC 2.5)", async () => {
    const { user, actions } = renderAdmin();
    await user.click(cafeRow(FERN.id).getByRole("button", { name: /remove/i }));

    expect(actions.softDeleteCafe).toHaveBeenCalledExactlyOnceWith(FERN.id);
    expect(
      await cafeRow(FERN.id).findByRole("button", { name: /restore/i })
    ).toBeInTheDocument();
    expect(cafeRow(FERN.id).getByText(/retired/i)).toBeInTheDocument();
    expect(lastMapProps().pins.map((p) => p.cafe.id)).not.toContain(FERN.id);
    expect(screen.getByText("2 CURATED STOPS")).toBeInTheDocument();
    expect(await toastStatus()).toHaveTextContent("200");
  });

  it("Restore brings a retired café back to the map (AC 2.7)", async () => {
    const { user, actions } = renderAdmin();
    await user.click(
      cafeRow(MARIGOLD.id).getByRole("button", { name: /restore/i })
    );

    expect(actions.restoreCafe).toHaveBeenCalledExactlyOnceWith(MARIGOLD.id);
    expect(
      await cafeRow(MARIGOLD.id).findByRole("button", { name: /remove/i })
    ).toBeInTheDocument();
    expect(lastMapProps().pins.map((p) => p.cafe.id)).toContain(MARIGOLD.id);
  });

  it("keeps the row as it was when Remove is rejected", async () => {
    const { user, actions } = renderAdmin();
    actions.softDeleteCafe.mockResolvedValue({
      status: 403,
      formError: "Only organizers can edit cafés.",
    });
    await user.click(cafeRow(FERN.id).getByRole("button", { name: /remove/i }));

    expect(await toastStatus()).toHaveTextContent("403");
    expect(
      cafeRow(FERN.id).getByRole("button", { name: /remove/i })
    ).toBeEnabled();
    expect(lastMapProps().pins.map((p) => p.cafe.id)).toContain(FERN.id);
  });

  it("clears the edit selection when the selected café is removed", async () => {
    const { user } = renderAdmin();
    await user.click(cafeRow(FERN.id).getByRole("button", { name: /edit/i }));
    await user.click(cafeRow(FERN.id).getByRole("button", { name: /remove/i }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /add a café/i })).toBeVisible()
    );
  });
});

describe("CafesAdmin default actions", () => {
  it("reports that organizer actions aren't connected yet", async () => {
    const user = userEvent.setup();
    render(
      <CafesAdmin
        seasons={ADMIN_SEASONS}
        managedSeasonId={ACTIVE_SEASON.id}
        cafes={MANAGED_CAFES}
      />
    );
    await user.click(
      seasonRow(DRAFT_SEASON.id).getByRole("button", { name: /set active/i })
    );

    expect(await toastStatus()).toHaveTextContent("500");
    expect(screen.getByText(ACTIONS_PENDING_MESSAGE)).toBeInTheDocument();
    expect(seasonRow(DRAFT_SEASON.id).getByText("DRAFT")).toBeInTheDocument();
  });
});
