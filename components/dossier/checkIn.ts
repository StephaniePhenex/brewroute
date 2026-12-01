// Check-in form contract (AC 5.2). Field names mirror the `reviews` columns in
// camelCase; the server action (Issue 7, Partner A) re-validates with Zod.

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

export interface CheckInInput {
  cafeId: string;
  coffeeQuality: number;
  ambiance: number;
  workspaceFriendliness: number;
  note: string;
}

export type CheckInErrors = Partial<Record<CheckInField, string>>;

export type CheckInResult =
  | { ok: true; firstStamp: boolean }
  | { ok: false; message: string; fieldErrors?: CheckInErrors };

export type SubmitReview = (input: CheckInInput) => Promise<CheckInResult>;

export type CheckInValidation =
  { ok: true; input: CheckInInput } | { ok: false; errors: CheckInErrors };

const SCORE_FIELDS: readonly ScoreField[] = [
  "coffeeQuality",
  "ambiance",
  "workspaceFriendliness",
];

/** Same cleaning the server applies: strip `<` / `>`, then trim. */
export function cleanNote(raw: string): string {
  return raw.replace(/[<>]/g, "").trim();
}

function isScore(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function noteError(raw: string): string | undefined {
  const length = cleanNote(raw).length;
  if (length < NOTE_MIN) {
    return `Tasting note must be at least ${NOTE_MIN} characters.`;
  }
  if (length > NOTE_MAX) {
    return `Tasting note must be ${NOTE_MAX} characters or fewer.`;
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
