// Organizer season input (Issue #9, AC 1.3–1.5). Stub for the RED commit.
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

export function parseSeasonInput(_input: unknown): ParseSeasonResult {
  throw new Error("Not implemented");
}

export function defaultPublicSeed(_name: string, _year: number): string {
  throw new Error("Not implemented");
}
