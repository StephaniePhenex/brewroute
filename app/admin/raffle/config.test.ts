import { describe, expect, it } from "vitest";
import { PUBLIC_SEED_MAX, parseRaffleConfig } from "@/app/admin/raffle/config";

const VALID = { minCheckins: 3, winnerCount: 2, publicSeed: "AUTUMN-2026" };

describe("parseRaffleConfig (AC 3.2)", () => {
  it("accepts integers ≥ 1 and a 1–64 character seed", () => {
    expect(parseRaffleConfig(VALID)).toEqual({ ok: true, data: VALID });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "3", 2 ** 31])(
    "rejects minCheckins %s",
    (minCheckins) => {
      const result = parseRaffleConfig({ ...VALID, minCheckins });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fieldErrors.minCheckins).toBeDefined();
    }
  );

  it.each([0, 2.5, Number.NaN])("rejects winnerCount %s", (winnerCount) => {
    const result = parseRaffleConfig({ ...VALID, winnerCount });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors.winnerCount).toBeDefined();
  });

  it("trims and strips < > from the seed", () => {
    expect(
      parseRaffleConfig({ ...VALID, publicSeed: "  <b>SEED</b> " })
    ).toEqual({ ok: true, data: { ...VALID, publicSeed: "bSEED/b" } });
  });

  it("rejects an empty or over-long seed", () => {
    for (const publicSeed of ["", "  <> ", "x".repeat(PUBLIC_SEED_MAX + 1)]) {
      const result = parseRaffleConfig({ ...VALID, publicSeed });
      expect(result.ok, publicSeed).toBe(false);
      if (!result.ok) expect(result.fieldErrors.publicSeed).toBeDefined();
    }
  });

  it("rejects a non-object", () => {
    expect(parseRaffleConfig(null).ok).toBe(false);
  });
});
