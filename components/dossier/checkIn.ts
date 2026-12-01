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

export function cleanNote(_raw: string): string {
  throw new Error("Not implemented");
}

export function validateCheckIn(
  _cafeId: string,
  _draft: CheckInDraft
): CheckInValidation {
  throw new Error("Not implemented");
}
