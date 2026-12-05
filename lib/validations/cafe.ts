// Organizer café input (Issue #9, AC 2.2–2.4). Stub for the RED commit.
export type CafeField = "name" | "address" | "latitude" | "longitude" | "tags";
export type CafeFieldErrors = Partial<Record<CafeField, string>>;

export interface CafeInput {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  tags: string[];
}

export type ParseCafeResult =
  | { ok: true; data: CafeInput }
  | { ok: false; fieldErrors: CafeFieldErrors };

export const CAFE_NAME_MAX = 80;
export const CAFE_ADDRESS_MAX = 200;
export const CAFE_TAG_MAX = 40;
export const CAFE_TAGS_MAX = 20;

export function parseCafeInput(_input: unknown): ParseCafeResult {
  throw new Error("Not implemented");
}

/** 8-4-4-4-12 hex id, the form Postgres accepts for uuid. */
export function isGuid(_value: unknown): _value is string {
  throw new Error("Not implemented");
}
