// Check-in form contract (AC 5.2). The submit result is the createReview
// Server Action's own CreateReviewResult. Validation mirrors
// lib/validations/review.ts without importing it, so zod stays out of the
// client bundle; checkIn.test.ts keeps the two in lockstep.
import type { CreateReviewResult } from "@/lib/reviews/createReview";
import type { ReviewInput } from "@/lib/validations/review";

export const NOTE_MIN = 10;
export const NOTE_MAX = 500;

export type ScoreField = "coffeeQuality" | "ambiance" | "workspaceFriendliness";
export type CheckInField = ScoreField | "note";

export interface CheckInDraft {
  coffeeQuality: number | null;
  ambiance: number | null;
  workspaceFriendliness: number | null;
  note: string;
}

export type CheckInInput = ReviewInput;
export type CheckInErrors = Partial<Record<CheckInField, string>>;
export type CheckInResult = CreateReviewResult;
export type CreatedReview = Extract<CreateReviewResult, { status: 201 }>;
export type SubmitReview = (input: CheckInInput) => Promise<CheckInResult>;

export type CheckInValidation =
  { ok: true; input: CheckInInput } | { ok: false; errors: CheckInErrors };

const SCORE_FIELDS: readonly ScoreField[] = [
  "coffeeQuality",
  "ambiance",
  "workspaceFriendliness",
];

/** Same cleaning as `sanitizeText`: strip `<`, `>` and NUL, then trim. */
export function cleanNote(raw: string): string {
  return raw.replace(/[<>\u0000]/g, "").trim();
}

/** Code points, the unit Postgres `char_length` uses (an emoji is 1). */
export function noteLength(text: string): number {
  return [...text].length;
}

function isScore(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function noteError(raw: string): string | undefined {
  const length = noteLength(cleanNote(raw));
  if (length < NOTE_MIN) return `Write at least ${NOTE_MIN} characters.`;
  if (length > NOTE_MAX) {
    return `Keep it to ${NOTE_MAX} characters or fewer.`;
  }
  return undefined;
}

export function validateCheckIn(
  cafeId: string,
  draft: CheckInDraft
): CheckInValidation {
  const errors: CheckInErrors = {};
  for (const field of SCORE_FIELDS) {
    if (!isScore(draft[field])) errors[field] = "Pick a score from 1 to 5.";
  }
  const note = noteError(draft.note);
  if (note) errors.note = note;

  const { coffeeQuality, ambiance, workspaceFriendliness } = draft;
  if (
    note ||
    !isScore(coffeeQuality) ||
    !isScore(ambiance) ||
    !isScore(workspaceFriendliness)
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    input: {
      cafeId,
      coffeeQuality,
      ambiance,
      workspaceFriendliness,
      note: cleanNote(draft.note),
    },
  };
}
