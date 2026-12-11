// Raffle configuration input (Issue #12, AC 3.2). Zod runs before any query.

export type RaffleConfigField = "minCheckins" | "winnerCount" | "publicSeed";
export type RaffleConfigFieldErrors = Partial<
  Record<RaffleConfigField, string>
>;

export interface RaffleConfigInput {
  minCheckins: number;
  winnerCount: number;
  publicSeed: string;
}

export type ParseRaffleConfigResult =
  | { ok: true; data: RaffleConfigInput }
  | { ok: false; fieldErrors: RaffleConfigFieldErrors };

/** Matches the seasons_public_seed CHECK (1–64 characters). */
export const PUBLIC_SEED_MAX = 64;

export function parseRaffleConfig(_input: unknown): ParseRaffleConfigResult {
  throw new Error("not implemented");
}
