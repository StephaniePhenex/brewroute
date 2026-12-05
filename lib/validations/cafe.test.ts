// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  CAFE_ADDRESS_MAX,
  CAFE_NAME_MAX,
  CAFE_TAG_MAX,
  CAFE_TAGS_MAX,
  isGuid,
  parseCafeInput,
} from "./cafe";

const VALID = {
  name: "Rosehip Espresso Bar",
  address: "12 Water St",
  latitude: 49.2846,
  longitude: -123.1088,
  tags: ["quiet", "fruity"],
};

function errorsFor(input: unknown) {
  const result = parseCafeInput(input);
  return result.ok ? {} : result.fieldErrors;
}

describe("parseCafeInput (AC 2.2, 2.3)", () => {
  it("accepts a valid café", () => {
    expect(parseCafeInput(VALID)).toEqual({ ok: true, data: VALID });
  });

  it("requires a name of at most 80 characters after sanitizing", () => {
    expect(errorsFor({ ...VALID, name: "  " }).name).toBeDefined();
    expect(errorsFor({ ...VALID, name: "<>" }).name).toBeDefined();
    expect(
      parseCafeInput({ ...VALID, name: "n".repeat(CAFE_NAME_MAX) }).ok
    ).toBe(true);
    expect(
      errorsFor({ ...VALID, name: "n".repeat(CAFE_NAME_MAX + 1) }).name
    ).toBeDefined();
  });

  it("requires an address of at most 200 characters", () => {
    expect(errorsFor({ ...VALID, address: "" }).address).toBeDefined();
    expect(
      errorsFor({ ...VALID, address: "a".repeat(CAFE_ADDRESS_MAX + 1) }).address
    ).toBeDefined();
  });

  it("strips < and > from text (AC 2.3)", () => {
    expect(
      parseCafeInput({
        ...VALID,
        name: "<img src=x>Bar",
        address: "1 <b>Main</b> St",
      })
    ).toMatchObject({
      ok: true,
      data: { name: "img src=xBar", address: "1 bMain/b St" },
    });
  });

  it.each([
    [90, true],
    [-90, true],
    [90.0001, false],
    [-90.0001, false],
  ])("latitude %s valid=%s", (latitude, ok) => {
    expect(parseCafeInput({ ...VALID, latitude }).ok).toBe(ok);
  });

  it.each([
    [180, true],
    [-180, true],
    [180.0001, false],
    [-180.0001, false],
  ])("longitude %s valid=%s", (longitude, ok) => {
    expect(parseCafeInput({ ...VALID, longitude }).ok).toBe(ok);
  });

  it.each([Number.NaN, Infinity, -Infinity, "49.2", null, undefined])(
    "reports %s coordinates on latitude and longitude",
    (bad) => {
      const errors = errorsFor({ ...VALID, latitude: bad, longitude: bad });
      expect(errors.latitude).toMatch(/latitude/i);
      expect(errors.longitude).toMatch(/longitude/i);
      expect(errors.name).toBeUndefined();
    }
  );

  it("requires at least one tag (AC 2.2)", () => {
    expect(errorsFor({ ...VALID, tags: [] }).tags).toBeDefined();
    expect(errorsFor({ ...VALID, tags: ["  ", "<>"] }).tags).toBeDefined();
    expect(errorsFor({ ...VALID, tags: "quiet" }).tags).toBeDefined();
    expect(errorsFor({ ...VALID, tags: [1] }).tags).toBeDefined();
  });

  it("sanitizes, trims and de-duplicates tags, dropping empty ones", () => {
    expect(
      parseCafeInput({
        ...VALID,
        tags: [" quiet ", "quiet", "<b>jazz</b>", "", "  "],
      })
    ).toMatchObject({ ok: true, data: { tags: ["quiet", "bjazz/b"] } });
  });

  it("caps tag length and count", () => {
    expect(
      errorsFor({ ...VALID, tags: ["t".repeat(CAFE_TAG_MAX + 1)] }).tags
    ).toBeDefined();
    const many = Array.from({ length: CAFE_TAGS_MAX + 1 }, (_, i) => `t${i}`);
    expect(errorsFor({ ...VALID, tags: many }).tags).toBeDefined();
    expect(
      parseCafeInput({ ...VALID, tags: many.slice(0, CAFE_TAGS_MAX) }).ok
    ).toBe(true);
  });

  it("drops unknown keys such as season_id, sort_order or deleted_at", () => {
    expect(
      parseCafeInput({
        ...VALID,
        seasonId: "x",
        sortOrder: 9,
        deletedAt: null,
      })
    ).toEqual({ ok: true, data: VALID });
  });

  it("reports every field for a non-object without throwing", () => {
    for (const input of [null, "cafe", 7, []]) {
      expect(Object.keys(errorsFor(input)).sort()).toEqual([
        "address",
        "latitude",
        "longitude",
        "name",
        "tags",
      ]);
    }
  });
});

describe("isGuid", () => {
  it("accepts 8-4-4-4-12 hex ids in either case", () => {
    expect(isGuid("3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f")).toBe(true);
    expect(isGuid("3F2B8C1E-6D4A-4B7E-9C2F-1A2B3C4D5E6F")).toBe(true);
    expect(isGuid("11111111-2222-3333-4444-555555555555")).toBe(true);
  });

  it.each([
    "",
    "cafe-rosehip",
    "3f2b8c1e6d4a4b7e9c2f1a2b3c4d5e6f",
    "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6",
    " 3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f",
    "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6g",
    null,
    42,
    {},
  ])("rejects %s", (value) => {
    expect(isGuid(value)).toBe(false);
  });
});

describe("parseCafeInput — Unicode (security review L1, L2)", () => {
  it("measures text in code points, like Postgres char_length", () => {
    expect(
      parseCafeInput({ ...VALID, name: "☕".repeat(CAFE_NAME_MAX) }).ok
    ).toBe(true);
    expect(
      parseCafeInput({ ...VALID, name: "😀".repeat(CAFE_NAME_MAX) }).ok
    ).toBe(true);
    expect(
      errorsFor({ ...VALID, name: "😀".repeat(CAFE_NAME_MAX + 1) }).name
    ).toBeDefined();
    expect(
      parseCafeInput({ ...VALID, tags: ["😀".repeat(CAFE_TAG_MAX)] }).ok
    ).toBe(true);
  });

  it("strips invisible and bidi-override characters from text and tags", () => {
    expect(
      parseCafeInput({
        ...VALID,
        name: "Rose​hip",
        address: "‮12 Water St",
        tags: ["​quiet", "quiet﻿", "⁧jazz"],
      })
    ).toMatchObject({
      ok: true,
      data: {
        name: "Rosehip",
        address: "12 Water St",
        tags: ["quiet", "jazz"],
      },
    });
    expect(errorsFor({ ...VALID, name: "​​" }).name).toBeDefined();
    expect(errorsFor({ ...VALID, tags: ["​"] }).tags).toBeDefined();
  });
});
