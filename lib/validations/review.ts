// RED stub (Issue #7): signatures only; implemented in the next commit.

export const NOTE_MIN = 0;
export const NOTE_MAX = 0;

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

export function noteLength(_text: string): number {
  throw new Error("not implemented");
}

export function sanitizeText(_text: string): string {
  throw new Error("not implemented");
}

export function parseReviewInput(_input: unknown): ParseReviewResult {
  throw new Error("not implemented");
}
