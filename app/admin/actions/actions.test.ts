// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrganizerActions } from "@/lib/admin/organizer";
import type { AdminActions } from "@/components/admin/contracts";

const organizer = {
  createSeason: vi.fn(),
  setActiveSeason: vi.fn(),
  createCafe: vi.fn(),
  updateCafe: vi.fn(),
  softDeleteCafe: vi.fn(),
  restoreCafe: vi.fn(),
};
const getRequestOrganizerActions = vi.fn(
  () => organizer as unknown as OrganizerActions
);
vi.mock("@/lib/admin/requestOrganizer", () => ({
  getRequestOrganizerActions,
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const seasons = await import("./seasons");
const cafes = await import("./cafes");

// Compile-time contract check: the real actions satisfy the UI's
// AdminActions, so the page can pass them straight to CafesAdmin.
const REAL: AdminActions = {
  createSeason: seasons.createSeason,
  setActiveSeason: seasons.setActiveSeason,
  createCafe: cafes.createCafe,
  updateCafe: cafes.updateCafe,
  softDeleteCafe: cafes.softDeleteCafe,
  restoreCafe: cafes.restoreCafe,
};

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const CAFE_ID = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";
const CAFE_INPUT = {
  name: "Rosehip",
  address: "12 Water St",
  latitude: 49.28,
  longitude: -123.1,
  tags: ["quiet"],
};
const SEASON_INPUT = {
  name: "Autumn Crawl",
  theme: "",
  minCheckins: 3,
  winnerCount: 1,
};

const CASES: Array<{
  name: keyof AdminActions;
  args: unknown[];
  ok: { status: number };
}> = [
  { name: "createSeason", args: [SEASON_INPUT], ok: { status: 201 } },
  { name: "setActiveSeason", args: [SEASON_ID], ok: { status: 200 } },
  { name: "createCafe", args: [SEASON_ID, CAFE_INPUT], ok: { status: 201 } },
  { name: "updateCafe", args: [CAFE_ID, CAFE_INPUT], ok: { status: 200 } },
  { name: "softDeleteCafe", args: [CAFE_ID], ok: { status: 200 } },
  { name: "restoreCafe", args: [CAFE_ID], ok: { status: 200 } },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("app/admin/actions", () => {
  it.each(CASES)(
    "$name forwards its arguments and revalidates on success",
    async ({ name, args, ok }) => {
      organizer[name].mockResolvedValue(ok);
      const run = REAL[name] as (...a: unknown[]) => Promise<unknown>;

      expect(await run(...args)).toBe(
        await organizer[name].mock.results[0]?.value
      );
      expect(organizer[name]).toHaveBeenCalledExactlyOnceWith(...args);
      expect(getRequestOrganizerActions).toHaveBeenCalledOnce();
      expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/", "layout");
    }
  );

  it.each(CASES)(
    "$name returns failures unchanged and does not revalidate",
    async ({ name, args }) => {
      const denied = { status: 403, formError: "Only organizers can do that." };
      organizer[name].mockResolvedValue(denied);
      const run = REAL[name] as (...a: unknown[]) => Promise<unknown>;

      expect(await run(...args)).toEqual(denied);
      expect(revalidatePath).not.toHaveBeenCalled();
    }
  );
});
