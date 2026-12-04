// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  NOTE_MAX,
  NOTE_MIN,
  noteLength,
  parseReviewInput,
  sanitizeText,
} from "./review";

const CAFE_ID = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";

function input(overrides: Record<string, unknown> = {}) {
  return {
    cafeId: CAFE_ID,
    coffeeQuality: 4,
    ambiance: 5,
    workspaceFriendliness: 3,
    note: "Bright Ethiopian pour-over, quiet back room.",
    ...overrides,
  };
}

function fieldErrors(raw: unknown) {
  const result = parseReviewInput(raw);
  if (result.ok) throw new Error("expected a validation failure");
  return result.fieldErrors;
}

describe("constants", () => {
  it("match the reviews.note CHECK (AC 5.2)", () => {
    expect(NOTE_MIN).toBe(10);
    expect(NOTE_MAX).toBe(500);
  });
});

describe("noteLength", () => {
  it("counts code points like Postgres char_length", () => {
    expect(noteLength("abc")).toBe(3);
    expect(noteLength("☕☕")).toBe(2);
    expect(noteLength("😀")).toBe(1); // one code point, two UTF-16 units
    expect(noteLength("")).toBe(0);
  });
});

describe("sanitizeText", () => {
  it("strips < and > (AC 5.2)", () => {
    expect(sanitizeText("<script>alert(1)</script>")).toBe(
      "scriptalert(1)/script"
    );
  });

  it("removes NUL, which Postgres rejects in text", () => {
    expect(sanitizeText("ab\u0000cd")).toBe("abcd");
  });

  it("trims after stripping, so stripped brackets can't leave edge spaces", () => {
    expect(sanitizeText("  < hello >  ")).toBe("hello");
  });
});

describe("parseReviewInput", () => {
  it("accepts a valid check-in and returns cleaned data", () => {
    const result = parseReviewInput(
      input({ note: "  <b>Fruity</b> and calm.  " })
    );
    expect(result).toEqual({
      ok: true,
      data: {
        cafeId: CAFE_ID,
        coffeeQuality: 4,
        ambiance: 5,
        workspaceFriendliness: 3,
        note: "bFruity/b and calm.",
      },
    });
  });

  it("accepts the score bounds 1 and 5", () => {
    expect(
      parseReviewInput(
        input({ coffeeQuality: 1, ambiance: 5, workspaceFriendliness: 1 })
      ).ok
    ).toBe(true);
  });

  it.each([
    ["0", 0],
    ["6", 6],
    ["a fraction", 2.5],
    ["a numeric string", "3"],
    ["missing", undefined],
    ["NaN", Number.NaN],
  ])("rejects a score that is %s (AC 5.2)", (_label, value) => {
    const errors = fieldErrors(
      input({
        coffeeQuality: value,
        ambiance: value,
        workspaceFriendliness: value,
      })
    );
    expect(Object.keys(errors).sort()).toEqual([
      "ambiance",
      "coffeeQuality",
      "workspaceFriendliness",
    ]);
    expect(errors.coffeeQuality).toBe("Pick a score from 1 to 5.");
  });

  it("accepts notes of exactly 10 and 500 code points", () => {
    expect(parseReviewInput(input({ note: "a".repeat(10) })).ok).toBe(true);
    expect(parseReviewInput(input({ note: "a".repeat(500) })).ok).toBe(true);
    expect(parseReviewInput(input({ note: "😀".repeat(500) })).ok).toBe(true);
  });

  it("rejects notes of 9 and 501 code points", () => {
    expect(fieldErrors(input({ note: "a".repeat(9) })).note).toBe(
      "Write at least 10 characters."
    );
    expect(fieldErrors(input({ note: "a".repeat(501) })).note).toBe(
      "Keep it to 500 characters or fewer."
    );
    expect(fieldErrors(input({ note: "😀".repeat(501) })).note).toBe(
      "Keep it to 500 characters or fewer."
    );
  });

  it("measures the note after trimming and stripping", () => {
    expect(fieldErrors(input({ note: "   short   " })).note).toBe(
      "Write at least 10 characters."
    );
    expect(fieldErrors(input({ note: "<<<<<<<<>>>>>>>>abc" })).note).toBe(
      "Write at least 10 characters."
    );
    expect(parseReviewInput(input({ note: ` ${"a".repeat(500)} ` })).ok).toBe(
      true
    );
  });

  it("rejects a whitespace-only or non-string note", () => {
    expect(fieldErrors(input({ note: " \n\t ".repeat(5) })).note).toBe(
      "Write at least 10 characters."
    );
    expect(fieldErrors(input({ note: 12345678901 })).note).toBe(
      "Write a tasting note."
    );
  });

  it("rejects a cafeId that is not a uuid", () => {
    expect(fieldErrors(input({ cafeId: "c-1" })).cafeId).toBe(
      "Choose a café to check in at."
    );
    expect(fieldErrors(input({ cafeId: undefined })).cafeId).toBe(
      "Choose a café to check in at."
    );
  });

  it("ignores unknown keys such as a client-supplied userId or seasonId", () => {
    const result = parseReviewInput(
      input({ userId: "someone-else", seasonId: "x", role: "ADMIN" })
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Object.keys(result.data).sort()).toEqual([
        "ambiance",
        "cafeId",
        "coffeeQuality",
        "note",
        "workspaceFriendliness",
      ]);
    }
  });

  it.each([null, undefined, "text", 42, []])(
    "returns field errors instead of throwing for %j",
    (raw) => {
      const errors = fieldErrors(raw);
      expect(errors.cafeId).toBeDefined();
      expect(errors.note).toBeDefined();
    }
  );
});
