// Organizer café input (Issue #9, AC 2.2–2.4). Runs before any query in
// lib/admin/organizer.ts and mirrors the cafes CHECKs in
// supabase/migrations/20261122000100_schema.sql (name 1–80, address 1–200,
// lat/lng in range, at least one non-empty tag, no < or >).
import { z } from "zod";
import { noteLength, sanitizeLabel } from "@/lib/validations/review";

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
  { ok: true; data: CafeInput } | { ok: false; fieldErrors: CafeFieldErrors };

export const CAFE_NAME_MAX = 80;
export const CAFE_ADDRESS_MAX = 200;
export const CAFE_TAG_MAX = 40;
export const CAFE_TAGS_MAX = 20;

/** Finite number in [-limit, limit]; NaN, ±Infinity and strings all fail. */
function coordinate(label: string, limit: number) {
  const error = `${label} must be between -${limit} and ${limit}.`;
  return z.number({ error }).min(-limit, { error }).max(limit, { error });
}

function requiredText(missing: string, max: number, tooLong: string) {
  return (
    z
      .string({ error: missing })
      .transform(sanitizeLabel)
      // Code points, like Postgres char_length in the cafes CHECKs.
      .refine((text) => noteLength(text) >= 1, { error: missing })
      .refine((text) => noteLength(text) <= max, { error: tooLong })
  );
}

const cafeInputSchema = z.object({
  name: requiredText(
    "Name the café.",
    CAFE_NAME_MAX,
    `Keep the name to ${CAFE_NAME_MAX} characters or fewer.`
  ),
  address: requiredText(
    "Add the café's address.",
    CAFE_ADDRESS_MAX,
    `Keep the address to ${CAFE_ADDRESS_MAX} characters or fewer.`
  ),
  latitude: coordinate("Latitude", 90),
  longitude: coordinate("Longitude", 180),
  tags: z
    .array(z.string(), { error: "Select at least one tag." })
    .transform((tags) => [
      ...new Set(tags.map(sanitizeLabel).filter((tag) => tag.length > 0)),
    ])
    .refine((tags) => tags.length >= 1, { error: "Select at least one tag." })
    .refine((tags) => tags.length <= CAFE_TAGS_MAX, {
      error: `Use ${CAFE_TAGS_MAX} tags or fewer.`,
    })
    .refine((tags) => tags.every((tag) => noteLength(tag) <= CAFE_TAG_MAX), {
      error: `Keep each tag to ${CAFE_TAG_MAX} characters or fewer.`,
    }),
});

const FIELDS: readonly CafeField[] = [
  "name",
  "address",
  "latitude",
  "longitude",
  "tags",
];

function isField(key: unknown): key is CafeField {
  return FIELDS.includes(key as CafeField);
}

/**
 * Validates untrusted café input. Unknown keys (`seasonId`, `sortOrder`,
 * `deletedAt`) are dropped: the season comes from the action argument, the
 * stop number from the server, and Remove/Restore have their own actions.
 * Never throws.
 */
export function parseCafeInput(input: unknown): ParseCafeResult {
  const candidate =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? input
      : {};
  const result = cafeInputSchema.safeParse(candidate);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: CafeFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (isField(field) && fieldErrors[field] === undefined) {
      fieldErrors[field] = issue.message;
    }
  }
  return { ok: false, fieldErrors };
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 8-4-4-4-12 hex id, the form Postgres accepts for uuid. */
export function isGuid(value: unknown): value is string {
  return typeof value === "string" && GUID.test(value);
}
