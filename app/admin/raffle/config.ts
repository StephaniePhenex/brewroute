// Raffle configuration input (Issue #12, AC 3.2). Zod runs before any query.
import { z } from "zod";
import { noteLength, sanitizeLabel } from "@/lib/validations/review";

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

const INT4_MAX = 2 ** 31 - 1;

const count = (label: string) => {
  const error = `${label} must be a whole number of at least 1.`;
  return z
    .number({ error })
    .int({ error })
    .min(1, { error })
    .max(INT4_MAX, { error });
};

const SEED_ERROR = `Public seed must be 1 to ${PUBLIC_SEED_MAX} characters.`;

const schema = z.object({
  minCheckins: count("Min check-ins"),
  winnerCount: count("Winners"),
  publicSeed: z
    .string({ error: SEED_ERROR })
    .transform(sanitizeLabel)
    .refine((s) => s.length > 0 && noteLength(s) <= PUBLIC_SEED_MAX, {
      error: SEED_ERROR,
    }),
});

const FIELDS: readonly RaffleConfigField[] = [
  "minCheckins",
  "winnerCount",
  "publicSeed",
];

export function parseRaffleConfig(input: unknown): ParseRaffleConfigResult {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };

  const fieldErrors: RaffleConfigFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    const field = FIELDS.find((f) => f === key);
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  // A non-object input has no field path; flag every field.
  if (Object.keys(fieldErrors).length === 0) {
    for (const field of FIELDS) fieldErrors[field] = "This value is required.";
  }
  return { ok: false, fieldErrors };
}
