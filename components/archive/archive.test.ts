import { describe, expect, it } from "vitest";
import {
  ALL_SEASONS,
  archiveEntries,
  seasonOptions,
} from "@/components/archive/archive";
import { MOCK_EXPLORER, MOCK_SEASON } from "@/lib/mocks/explore";
import { MOCK_STAMP_DATA, MOCK_SUMMER_SEASON } from "@/lib/mocks/stamp";

const entryFor = (id: string, session = MOCK_EXPLORER) =>
  archiveEntries(MOCK_STAMP_DATA, session, ALL_SEASONS).find(
    (e) => e.review.id === id
  )!;

describe("seasonOptions (AC 6.1)", () => {
  it("offers All seasons, then each season with its status", () => {
    expect(seasonOptions(MOCK_STAMP_DATA.seasons)).toEqual([
      { value: ALL_SEASONS, label: "All seasons" },
      { value: MOCK_SEASON.id, label: "Autumn Pour-Over Crawl · ACTIVE" },
      {
        value: MOCK_SUMMER_SEASON.id,
        label: "Summer Cold Brew Walk · ARCHIVED",
      },
    ]);
  });
});

describe("archiveEntries (AC 6.1 / 6.2)", () => {
  it("lists every review newest first for All seasons", () => {
    const entries = archiveEntries(MOCK_STAMP_DATA, null, ALL_SEASONS);

    expect(entries).toHaveLength(11);
    const times = entries.map((e) => Date.parse(e.review.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(entries[0]!.review.id).toBe("r-09");
    expect(entries.at(-1)!.review.id).toBe("s-02");
  });

  it("filters to one season", () => {
    const summer = archiveEntries(MOCK_STAMP_DATA, null, MOCK_SUMMER_SEASON.id);
    expect(summer.map((e) => e.review.id)).toEqual(["s-01", "s-02"]);
    expect(archiveEntries(MOCK_STAMP_DATA, null, MOCK_SEASON.id)).toHaveLength(
      9
    );
  });

  it("returns nothing for an unknown season id", () => {
    expect(archiveEntries(MOCK_STAMP_DATA, null, "season-nope")).toEqual([]);
  });

  it("shows the café name, tags and season name", () => {
    expect(entryFor("r-05")).toMatchObject({
      cafeName: "Rosehip Espresso Bar",
      retired: false,
      tags: ["pastry", "jazz"],
      seasonName: "Autumn Pour-Over Crawl",
    });
  });

  it("labels a review of a soft-deleted café as retired (AC 2.6)", () => {
    expect(entryFor("r-04")).toMatchObject({
      cafeName: "Marigold Social",
      retired: true,
    });
  });

  it("marks the signed-in explorer's own reviews with (you)", () => {
    expect(entryFor("r-01")).toMatchObject({ author: "Wren (you)", own: true });
    expect(entryFor("r-05")).toMatchObject({ author: "Mika", own: false });
  });

  it("marks nothing as own when signed out", () => {
    const entries = archiveEntries(MOCK_STAMP_DATA, null, ALL_SEASONS);
    expect(entries.some((e) => e.own)).toBe(false);
    expect(entries.find((e) => e.review.id === "r-01")!.author).toBe("Wren");
  });

  it("formats the date in Vancouver time", () => {
    // 03:00 UTC on Aug 1 is still Jul 31 in Vancouver.
    expect(entryFor("s-01").date).toBe("Jul 31, 2026");
    expect(entryFor("r-01").date).toBe("Oct 4, 2026");
  });

  it("keeps a review whose café is missing, without crashing", () => {
    const source = {
      ...MOCK_STAMP_DATA,
      cafes: MOCK_STAMP_DATA.cafes.filter((c) => c.id !== "cafe-rosehip"),
    };
    const entry = archiveEntries(source, null, ALL_SEASONS).find(
      (e) => e.review.id === "r-05"
    )!;
    expect(entry).toMatchObject({ cafeName: "Unknown café", tags: [] });
  });
});
