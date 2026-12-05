// Check-in input validation (Issue #7, AC 5.2). Runs before any query in
// createReview. Mirrors the reviews CHECKs in
// supabase/migrations/20261122000100_schema.sql so a note that passes here is
// never rejected by Postgres.
import { z } from "zod";

export const NOTE_MIN = 10;
export const NOTE_MAX = 500;

export type ReviewField =
  "cafeId" | "coffeeQuality" | "ambiance" | "workspaceFriendliness" | "note";

export interface ReviewInput {
  cafeId: string;
  coffeeQuality: number;
  ambiance: number;
  workspaceFriendliness: number;
  note: string;
}

export type ReviewFieldErrors = Partial<Record<ReviewField, string>>;

export type ParseReviewResult =
  | { ok: true; data: ReviewInput }
  | { ok: false; fieldErrors: ReviewFieldErrors };

/**
 * Length in Unicode code points, the unit Postgres `char_length` uses. The
 * drawer's `n/500` counter should use this too, so an emoji counts as 1.
 */
export function noteLength(text: string): number {
  return [...text].length;
}

/** Strips `<`, `>` (AC 5.2) and NUL (invalid in Postgres text), then trims. */
export function sanitizeText(text: string): string {
  return text.replace(/[<>\u0000]/g, "").trim();
}

/**
 * sanitizeText for short labels (season names and themes, café names,
 * addresses and tags, Issue #9): line breaks and tabs become spaces, and
 * other control, zero-width and bidi-override characters are removed, as
 * ensure_current_user does for display names. Measure the result with
 * noteLength (code points).
 */
export function sanitizeLabel(text: string): string {
  return sanitizeText(
    text.replace(/[\t\n\v\f\r]/g, " ").replace(/[\p{Cc}​-‏‪-‮⁠-⁩﻿]/gu, "")
  );
}

const SCORE_ERROR = "Pick a score from 1 to 5.";

const score = z
  .number({ error: SCORE_ERROR })
  .int({ error: SCORE_ERROR })
  .min(1, { error: SCORE_ERROR })
  .max(5, { error: SCORE_ERROR });

const reviewInputSchema = z.object({
  // guid, not uuid: Postgres accepts any 8-4-4-4-12 hex id, including the
  // fixed ids used in seeds and tests.
  cafeId: z.guid({ error: "Choose a café to check in at." }),
  coffeeQuality: score,
  ambiance: score,
  workspaceFriendliness: score,
  note: z
    .string({ error: "Write a tasting note." })
    .transform(sanitizeText)
    .refine((note) => noteLength(note) >= NOTE_MIN, {
      error: `Write at least ${NOTE_MIN} characters.`,
    })
    .refine((note) => noteLength(note) <= NOTE_MAX, {
      error: `Keep it to ${NOTE_MAX} characters or fewer.`,
    }),
});

const FIELDS: readonly ReviewField[] = [
  "cafeId",
  "coffeeQuality",
  "ambiance",
  "workspaceFriendliness",
  "note",
];

function isField(key: unknown): key is ReviewField {
  return FIELDS.includes(key as ReviewField);
}

/**
 * Validates untrusted check-in input. Unknown keys (a client-supplied
 * `userId`, `seasonId` or `role`) are dropped; identity and season always
 * come from the server. Never throws: anything that isn't a plain object is
 * validated as `{}`, so every field reports its own error.
 */
export function parseReviewInput(input: unknown): ParseReviewResult {
  const candidate =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? input
      : {};
  const result = reviewInputSchema.safeParse(candidate);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: ReviewFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (isField(field) && fieldErrors[field] === undefined) {
      fieldErrors[field] = issue.message;
    }
  }
  return { ok: false, fieldErrors };
}
