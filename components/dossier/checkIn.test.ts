import { describe, expect, it } from "vitest";
import {
  NOTE_MAX,
  NOTE_MIN,
  cleanNote,
  validateCheckIn,
  type CheckInDraft,
} from "@/components/dossier/checkIn";
import {
  NOTE_MAX as SERVER_NOTE_MAX,
  NOTE_MIN as SERVER_NOTE_MIN,
  parseReviewInput,
  sanitizeText,
} from "@/lib/validations/review";

const VALID: CheckInDraft = {
  coffeeQuality: 4,
  ambiance: 5,
  workspaceFriendliness: 3,
  note: "Bright, jammy natural Ethiopian.",
};

describe("cleanNote", () => {
  it("trims and strips < and > (AC 5.2)", () => {
    expect(cleanNote("  <b>Silky</b> body  ")).toBe("bSilky/b body");
  });
});

describe("validateCheckIn (AC 5.2)", () => {
  it("returns the typed payload for a valid draft", () => {
    expect(validateCheckIn("cafe-1", VALID)).toEqual({
      ok: true,
      input: { cafeId: "cafe-1", ...VALID },
    });
  });

  it("sends the cleaned note, not the raw textarea value", () => {
    const result = validateCheckIn("cafe-1", {
      ...VALID,
      note: "   <i>Velvety cortado</i>   ",
    });
    expect(result.ok && result.input.note).toBe("iVelvety cortado/i");
  });

  it.each([
    ["missing", null],
    ["zero", 0],
    ["six", 6],
    ["non-integer", 2.5],
  ])("rejects a %s score", (_label, score) => {
    const result = validateCheckIn("cafe-1", {
      ...VALID,
      ambiance: score,
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.ambiance).toMatch(/1 to 5/);
    expect(!result.ok && result.errors.coffeeQuality).toBeUndefined();
  });

  it("flags every missing score at once", () => {
    const result = validateCheckIn("cafe-1", {
      coffeeQuality: null,
      ambiance: null,
      workspaceFriendliness: null,
      note: VALID.note,
    });
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual([
      "ambiance",
      "coffeeQuality",
      "workspaceFriendliness",
    ]);
  });

  it(`rejects a note shorter than ${NOTE_MIN} characters after trimming`, () => {
    const result = validateCheckIn("cafe-1", {
      ...VALID,
      // 13 raw characters, but only "short" survives trim + sanitising.
      note: "  <<short>>  ",
    });
    expect(!result.ok && result.errors.note).toMatch(/at least 10/);
  });

  it(`accepts exactly ${NOTE_MIN} and ${NOTE_MAX} characters`, () => {
    for (const note of ["a".repeat(NOTE_MIN), "a".repeat(NOTE_MAX)]) {
      expect(validateCheckIn("cafe-1", { ...VALID, note }).ok).toBe(true);
    }
  });

  it(`rejects a note longer than ${NOTE_MAX} characters`, () => {
    const result = validateCheckIn("cafe-1", {
      ...VALID,
      note: "a".repeat(NOTE_MAX + 1),
    });
    expect(!result.ok && result.errors.note).toMatch(/500 characters or fewer/);
  });
});

// The form mirrors lib/validations/review.ts without importing it, so zod
// stays out of the client bundle. These tests keep the two in lockstep.
describe("parity with the server Zod schema", () => {
  const CAFE = "00000000-0000-4000-8000-000000000001";

  it("shares the note bounds", () => {
    expect([NOTE_MIN, NOTE_MAX]).toEqual([SERVER_NOTE_MIN, SERVER_NOTE_MAX]);
  });

  it.each([
    "  <b>Silky</b> body  ",
    "nul\u0000byte in the middle of a note",
    "☕️".repeat(5),
  ])("cleans %j exactly like sanitizeText", (raw) => {
    expect(cleanNote(raw)).toBe(sanitizeText(raw));
  });

  it.each([
    ["valid", VALID],
    ["9 chars", { ...VALID, note: "a".repeat(9) }],
    ["10 emoji", { ...VALID, note: "🍑".repeat(10) }],
    ["500 emoji", { ...VALID, note: "🍑".repeat(500) }],
    ["501 emoji", { ...VALID, note: "🍑".repeat(501) }],
    ["tags only", { ...VALID, note: "<<<<<<<<<<<<>>>" }],
    ["score 0", { ...VALID, coffeeQuality: 0 }],
    ["score 4.5", { ...VALID, ambiance: 4.5 }],
  ])("agrees with parseReviewInput on %s", (_label, draft) => {
    const client = validateCheckIn(CAFE, draft);
    const server = parseReviewInput({ cafeId: CAFE, ...draft });
    expect(client.ok).toBe(server.ok);
    if (client.ok && server.ok) expect(client.input).toEqual(server.data);
    if (!client.ok && !server.ok) {
      expect(client.errors).toEqual(server.fieldErrors);
    }
  });
});
