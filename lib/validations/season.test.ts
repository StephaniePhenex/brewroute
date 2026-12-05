// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  defaultPublicSeed,
  parseSeasonInput,
  SEASON_NAME_MAX,
  SEASON_THEME_MAX,
} from "./season";

const VALID = {
  name: "Autumn Crawl",
  theme: "Quiet corners",
  minCheckins: 3,
  winnerCount: 2,
};

function errorsFor(input: unknown) {
  const result = parseSeasonInput(input);
  return result.ok ? {} : result.fieldErrors;
}

describe("parseSeasonInput (AC 1.3, 1.4)", () => {
  it("accepts a valid season and trims the text", () => {
    expect(
      parseSeasonInput({ ...VALID, name: "  Autumn Crawl ", theme: " Jazz " })
    ).toEqual({
      ok: true,
      data: { ...VALID, name: "Autumn Crawl", theme: "Jazz" },
    });
  });

  it("rejects a name shorter than 3 characters after trimming (AC 1.3)", () => {
    expect(errorsFor({ ...VALID, name: "  ab  " }).name).toMatch(/3/);
    expect(parseSeasonInput({ ...VALID, name: " abc " }).ok).toBe(true);
  });

  it("strips < and > before measuring the name", () => {
    expect(errorsFor({ ...VALID, name: "<a>" }).name).toBeDefined();
    expect(parseSeasonInput({ ...VALID, name: "<b>Fall</b>" })).toMatchObject({
      ok: true,
      data: { name: "bFall/b" },
    });
  });

  it("caps the name at 80 characters", () => {
    expect(
      parseSeasonInput({ ...VALID, name: "a".repeat(SEASON_NAME_MAX) }).ok
    ).toBe(true);
    expect(
      errorsFor({ ...VALID, name: "a".repeat(SEASON_NAME_MAX + 1) }).name
    ).toBeDefined();
  });

  it("allows an empty theme, caps it at 200 and defaults a missing one to ''", () => {
    expect(parseSeasonInput({ ...VALID, theme: "" })).toMatchObject({
      ok: true,
      data: { theme: "" },
    });
    const noTheme = { name: VALID.name, minCheckins: 3, winnerCount: 2 };
    expect(parseSeasonInput(noTheme)).toMatchObject({
      ok: true,
      data: { theme: "" },
    });
    expect(
      errorsFor({ ...VALID, theme: "t".repeat(SEASON_THEME_MAX + 1) }).theme
    ).toBeDefined();
  });

  it.each([0, -1, 1.5, Number.NaN, Infinity, "3", null, 2 ** 31])(
    "rejects %s for min check-ins and winners (AC 1.4)",
    (bad) => {
      const errors = errorsFor({
        ...VALID,
        minCheckins: bad,
        winnerCount: bad,
      });
      expect(errors.minCheckins).toBeDefined();
      expect(errors.winnerCount).toBeDefined();
      expect(errors.name).toBeUndefined();
    }
  );

  it("accepts the int4 maximum", () => {
    expect(parseSeasonInput({ ...VALID, minCheckins: 2 ** 31 - 1 }).ok).toBe(
      true
    );
  });

  it("drops unknown keys such as status or public_seed", () => {
    const result = parseSeasonInput({
      ...VALID,
      status: "ACTIVE",
      publicSeed: "x",
    });
    expect(result).toEqual({ ok: true, data: VALID });
  });

  it("reports every field for a non-object without throwing", () => {
    for (const input of [null, undefined, "season", 42, []]) {
      expect(Object.keys(errorsFor(input)).sort()).toEqual([
        "minCheckins",
        "name",
        "winnerCount",
      ]);
    }
  });
});

describe("defaultPublicSeed (AC 1.5)", () => {
  it("is <NAME-SLUG>-<YEAR> in upper case", () => {
    expect(defaultPublicSeed("Autumn Crawl", 2026)).toBe("AUTUMN-CRAWL-2026");
  });

  it("folds accents and collapses punctuation and spaces", () => {
    expect(defaultPublicSeed("  Café  Crème — Été! ", 2026)).toBe(
      "CAFE-CREME-ETE-2026"
    );
  });

  it("cuts the slug to 16 characters without a trailing dash", () => {
    const seed = defaultPublicSeed("Winter Espresso Walk", 2027);
    expect(seed).toBe("WINTER-ESPRESSO-2027");
    expect(seed.split("-").slice(0, -1).join("-").length).toBeLessThanOrEqual(
      16
    );
    expect(defaultPublicSeed("abcdefghijklmnopqrst", 2026)).toBe(
      "ABCDEFGHIJKLMNOP-2026"
    );
  });

  it("falls back to SEASON when the name has no letters or digits", () => {
    expect(defaultPublicSeed("☕☕☕", 2026)).toBe("SEASON-2026");
  });

  it("never contains < or > and stays within 64 characters", () => {
    const seed = defaultPublicSeed("<script>alert(1)</script>", 2026);
    expect(seed).not.toMatch(/[<>]/);
    expect(seed.length).toBeLessThanOrEqual(64);
  });
});

describe("parseSeasonInput — Unicode (security review L1, L2)", () => {
  it("measures the name in code points, like Postgres char_length", () => {
    // "😀a" is 3 UTF-16 units but 2 code points: char_length rejects it.
    expect(errorsFor({ ...VALID, name: "😀a" }).name).toBeDefined();
    expect(parseSeasonInput({ ...VALID, name: "😀😀😀" }).ok).toBe(true);
    expect(
      parseSeasonInput({ ...VALID, name: "😀".repeat(SEASON_NAME_MAX) }).ok
    ).toBe(true);
    expect(
      errorsFor({ ...VALID, name: "😀".repeat(SEASON_NAME_MAX + 1) }).name
    ).toBeDefined();
  });

  it("strips control, zero-width and bidi-override characters", () => {
    expect(
      parseSeasonInput({
        ...VALID,
        name: "‮Autumn​ Crawl⁦",
        theme: "﻿Jazz\u0007",
      })
    ).toMatchObject({
      ok: true,
      data: { name: "Autumn Crawl", theme: "Jazz" },
    });
    expect(errorsFor({ ...VALID, name: "​‌‍ab" }).name).toBeDefined();
  });
});
