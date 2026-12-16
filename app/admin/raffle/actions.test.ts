// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RaffleActions } from "@/app/admin/raffle/raffleActions";
import type { RaffleDeskActions } from "@/app/admin/raffle/RaffleDashboard";

const raffle = {
  getDashboard: vi.fn(),
  previewRaffle: vi.fn(),
  runRaffle: vi.fn(),
  verifyRaffle: vi.fn(),
  updateRaffleConfig: vi.fn(),
};
vi.mock("@/app/admin/raffle/requestRaffle", () => ({
  getRequestRaffleActions: () => raffle as unknown as RaffleActions,
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const actions = await import("./actions");

// Compile-time contract: the Server Actions satisfy what the desk calls.
const REAL: RaffleDeskActions = actions;
const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const CONFIG = { minCheckins: 2, winnerCount: 1, publicSeed: "S" };

beforeEach(() => vi.clearAllMocks());

describe("raffle Server Actions", () => {
  it("delegate to the request-scoped rules and return their result", async () => {
    raffle.previewRaffle.mockResolvedValue({ status: 200, draw: {} });
    raffle.verifyRaffle.mockResolvedValue({ status: 200, drawn: false });
    expect(await REAL.previewRaffle(SEASON_ID)).toEqual({
      status: 200,
      draw: {},
    });
    expect(await REAL.verifyRaffle(SEASON_ID)).toEqual({
      status: 200,
      drawn: false,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refresh cached pages after a published draw or a saved config", async () => {
    raffle.runRaffle.mockResolvedValue({ status: 200, dashboard: {} });
    raffle.updateRaffleConfig.mockResolvedValue({ status: 200, season: {} });
    await REAL.runRaffle(SEASON_ID);
    await REAL.updateRaffleConfig(SEASON_ID, CONFIG);
    expect(raffle.updateRaffleConfig).toHaveBeenCalledWith(SEASON_ID, CONFIG);
    expect(revalidatePath).toHaveBeenCalledTimes(2);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("do not refresh after a 409", async () => {
    raffle.runRaffle.mockResolvedValue({ status: 409, formError: "drawn" });
    expect(await REAL.runRaffle(SEASON_ID)).toMatchObject({ status: 409 });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
