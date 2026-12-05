// Organizer season input (Issue #9, AC 1.3–1.5). Runs before any query in
// lib/admin/organizer.ts and mirrors the seasons CHECKs in
// supabase/migrations/20261122000100_schema.sql, so a season that passes here
// is never rejected by Postgres.
import { z } from "zod";
import { noteLength, sanitizeLabel } from "@/lib/validations/review";

export type SeasonField = "name" | "theme" | "minCheckins" | "winnerCount";
export type SeasonFieldErrors = Partial<Record<SeasonField, string>>;

/** Raw modal values; this module's Zod schema is the authority. */
export interface NewSeasonInput {
  name: string;
  theme: string;
  minCheckins: number;
  winnerCount: number;
}

export type ParseSeasonResult =
  | { ok: true; data: NewSeasonInput }
  | { ok: false; fieldErrors: SeasonFieldErrors };

export const SEASON_NAME_MIN = 3;
export const SEASON_NAME_MAX = 80;
export const SEASON_THEME_MAX = 200;
export const SEASON_SLUG_MAX = 16;

/** Postgres `integer` upper bound; larger counts would fail with 22003. */
const INT4_MAX = 2 ** 31 - 1;

function count(label: string) {
  const error = `${label} must be a whole number of at least 1.`;
  return z
    .number({ error })
    .int({ error })
    .min(1, { error })
    .max(INT4_MAX, { error: `${label} is too large.` });
}

const seasonInputSchema = z.object({
  name: z
    .string({ error: "Name the season." })
    .transform(sanitizeLabel)
    // Code points, like Postgres char_length in seasons_name_check.
    .refine((name) => noteLength(name) >= SEASON_NAME_MIN, {
      error: `Use at least ${SEASON_NAME_MIN} characters.`,
    })
    .refine((name) => noteLength(name) <= SEASON_NAME_MAX, {
      error: `Keep it to ${SEASON_NAME_MAX} characters or fewer.`,
    }),
  theme: z
    .string({ error: "The theme must be text." })
    .default("")
    .transform(sanitizeLabel)
    .refine((theme) => noteLength(theme) <= SEASON_THEME_MAX, {
      error: `Keep the theme to ${SEASON_THEME_MAX} characters or fewer.`,
    }),
  minCheckins: count("Min check-ins"),
  winnerCount: count("Winners"),
});

const FIELDS: readonly SeasonField[] = [
  "name",
  "theme",
  "minCheckins",
  "winnerCount",
];

function isField(key: unknown): key is SeasonField {
  return FIELDS.includes(key as SeasonField);
}

/**
 * Validates untrusted season input. Unknown keys (`status`, `publicSeed`,
 * raffle fields) are dropped: status changes only through activate_season and
 * the seed is generated on the server. Never throws.
 */
export function parseSeasonInput(input: unknown): ParseSeasonResult {
  const candidate =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? input
      : {};
  const result = seasonInputSchema.safeParse(candidate);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: SeasonFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (isField(field) && fieldErrors[field] === undefined) {
      fieldErrors[field] = issue.message;
    }
  }
  return { ok: false, fieldErrors };
}

/**
 * Default public seed `<NAME-SLUG(≤16)>-<YEAR>` (AC 1.5): upper case, accents
 * folded, every run of other characters turned into one dash, cut to 16
 * characters. A name with no letters or digits becomes `SEASON`.
 */
export function defaultPublicSeed(name: string, year: number): string {
  const slug =
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, SEASON_SLUG_MAX)
      .replace(/-+$/, "") || "SEASON";
  return `${slug}-${year}`;
}
