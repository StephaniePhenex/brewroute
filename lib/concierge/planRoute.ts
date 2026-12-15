// planRoute: the concierge pipeline behind the /concierge Server Action
// (Issue #11, AC 7.1–7.4).
//
// Order: Clerk session (302) → Zod (400) → per-user rate limit (429) →
// active season → the three tools in a fixed order → optional narration. The tools and the code here score,
// prune and order the stops; the model (an injected narrator) only writes a
// short reply about a finished itinerary and gets a copy, so it can never
// change the route. A narrator failure still returns the route, and so does a
// rate-limiter failure, but without narration so an outage can't become
// unlimited Claude spend (Issue #31).
import { z } from "zod";
import { signInRedirect } from "@/lib/auth/rbac";
import { DatabaseError } from "@/lib/reviews/createReview";
import { noteLength, sanitizeText } from "@/lib/validations/review";
import type { TravelMode } from "./geo";
import {
  citationFor,
  pruneToBudget,
  scoreCafe,
  tagOverlap,
  topCandidates,
} from "./scoring";
import {
  calculateRouteOrder,
  extractKeywords,
  getSeasonalCafes,
  searchCafeReviews,
  withReviewCache,
  type CalculateRouteOrderOutput,
  type ConciergeDataSource,
  type RouteCafe,
} from "./tools";

export const MOOD_CHIPS = [
  "Quiet / Reading",
  "Jazz",
  "Workspace",
  "Cozy",
] as const;
export const FLAVOR_CHIPS = [
  "Fruity / floral",
  "Chocolatey",
  "Nutty",
  "Cold brew",
] as const;
export const DEFAULT_MOODS: readonly string[] = ["Quiet / Reading"];
export const DEFAULT_FLAVORS: readonly string[] = ["Fruity / floral"];
export const TIME_BUDGETS = [60, 90, 120, 180] as const;
export type TimeBudget = (typeof TIME_BUDGETS)[number];
export const DEFAULT_TIME_BUDGET: TimeBudget = 120;
export const TRAVEL_MODES = ["foot", "bike"] as const;
export const DEFAULT_MODE: TravelMode = "foot";
export const PROMPT_MAX = 500;
/** The narrative shown to explorers is clipped to this many characters. */
export const NARRATIVE_MAX = 600;
export const CHIP_MAX = 40;
export const CHIPS_MAX = 8;

export interface ConciergeInput {
  prompt: string;
  moods: string[];
  flavors: string[];
  timeBudget: TimeBudget;
  mode: TravelMode;
}

export type ConciergeField = keyof ConciergeInput;
export type ConciergeFieldErrors = Partial<Record<ConciergeField, string>>;

export type ParseConciergeResult =
  | { ok: true; data: ConciergeInput }
  | { ok: false; fieldErrors: ConciergeFieldErrors };

const chips = (defaults: readonly string[], label: string) =>
  z
    .array(
      z.string({ error: `Pick ${label} from the list.` }).max(CHIP_MAX, {
        error: `Keep each ${label} under ${CHIP_MAX} characters.`,
      }),
      { error: `Pick ${label} from the list.` }
    )
    .max(CHIPS_MAX, { error: `Pick at most ${CHIPS_MAX}.` })
    .transform((list) => list.map(sanitizeText).filter(Boolean))
    .default(() => [...defaults]);

const BUDGET_ERROR = "Pick 60, 90, 120 or 180 minutes.";

const conciergeInputSchema = z.object({
  prompt: z
    .string({ error: "Describe your ideal crawl in words." })
    .transform(sanitizeText)
    .refine((prompt) => noteLength(prompt) <= PROMPT_MAX, {
      error: `Keep it to ${PROMPT_MAX} characters or fewer.`,
    })
    .default(""),
  moods: chips(DEFAULT_MOODS, "a mood"),
  flavors: chips(DEFAULT_FLAVORS, "a flavor"),
  timeBudget: z
    .union(
      TIME_BUDGETS.map((m) => z.literal(m)),
      { error: BUDGET_ERROR }
    )
    .default(DEFAULT_TIME_BUDGET),
  mode: z
    .enum(TRAVEL_MODES, { error: "Choose Foot or Bike." })
    .default(DEFAULT_MODE),
});

const FIELDS: readonly ConciergeField[] = [
  "prompt",
  "moods",
  "flavors",
  "timeBudget",
  "mode",
];

function isField(key: unknown): key is ConciergeField {
  return FIELDS.includes(key as ConciergeField);
}

/**
 * Validates untrusted concierge input. Unknown keys (a client `seasonId` or
 * `userId`) are dropped; the season always comes from the server. Never
 * throws: anything that isn't a plain object is validated as `{}`.
 */
export function parseConciergeInput(input: unknown): ParseConciergeResult {
  const candidate =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? input
      : {};
  const result = conciergeInputSchema.safeParse(candidate);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: ConciergeFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (isField(field) && fieldErrors[field] === undefined) {
      fieldErrors[field] = issue.message;
    }
  }
  return { ok: false, fieldErrors };
}

export type ConciergeTool =
  "getSeasonalCafes" | "searchCafeReviews" | "calculateRouteOrder";

export interface ConciergeStep {
  tool: ConciergeTool;
  /** One human-readable line for the visible step log. */
  detail: string;
}

export interface Itinerary extends CalculateRouteOrderOutput {
  timeBudget: TimeBudget;
  mode: TravelMode;
}

export interface NarrateInput {
  prompt: string;
  moods: string[];
  flavors: string[];
  itinerary: Itinerary;
}

/** Writes a short reply about a finished itinerary (the model). */
export interface ConciergeNarrator {
  narrate(input: NarrateInput): Promise<string>;
}

/** One call's verdict from the shared per-user limiter (Issue #31). */
export interface RateLimitVerdict {
  allowed: boolean;
  /** Seconds until the window resets; 0 when allowed. */
  retryAfterSeconds: number;
}

export interface PlanRouteDeps {
  isSignedIn(): Promise<boolean>;
  /**
   * Spends one plan from the caller's budget. Called only after the sign-in
   * check and validation, before the season lookup.
   */
  consumeRateLimit(): Promise<RateLimitVerdict>;
  /** The ACTIVE season's id, or null when none is running. */
  getActiveSeasonId(): Promise<string | null>;
  /**
   * Builds the user-scoped data source. Called only after the sign-in check,
   * validation and season lookup.
   */
  getSource(): ConciergeDataSource;
  narrator?: ConciergeNarrator;
  /** Server-side log of failures; receives only a step name and code. */
  logError?(step: string, code: string | undefined): void;
}

export type PlanRouteResult =
  | { status: 302; location: string }
  | { status: 400; fieldErrors: ConciergeFieldErrors; formError?: string }
  | {
      status: 200;
      steps: ConciergeStep[];
      itinerary: Itinerary;
      /** The model's reply, or null without a narrator or when it failed. */
      narrative: string | null;
    }
  | { status: 429; formError: string }
  | { status: 500; formError: string };

const NO_SEASON =
  "No season is running right now, so there's no route to plan.";
const FAILED = "The concierge couldn't plan a route. Please try again.";

function defaultLogError(step: string, code: string | undefined): void {
  console.error(`[concierge.${step}] failed (code ${code ?? "unknown"})`);
}

const errorCode = (error: unknown): string | undefined =>
  error instanceof DatabaseError ? error.code : undefined;

const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

function rateLimited(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `You've planned a lot of routes. Try again in about ${plural(minutes, "minute")}.`;
}

const listOrNone = (items: readonly string[]): string =>
  items.length > 0 ? items.join(", ") : "no tags";

export async function planRoute(
  input: unknown,
  deps: PlanRouteDeps
): Promise<PlanRouteResult> {
  if (!(await deps.isSignedIn())) return signInRedirect("/concierge");

  const parsed = parseConciergeInput(input);
  if (!parsed.ok) return { status: 400, fieldErrors: parsed.fieldErrors };
  const { prompt, moods, flavors, timeBudget, mode } = parsed.data;
  const log = deps.logError ?? defaultLogError;

  // Fail open for the route, closed for Claude: a limiter error still plans
  // (the reads are ones RLS already allows) but drops the narrator.
  let narrator = deps.narrator;
  try {
    const verdict = await deps.consumeRateLimit();
    if (!verdict.allowed) {
      log("rateLimit", "429");
      return {
        status: 429,
        formError: rateLimited(verdict.retryAfterSeconds),
      };
    }
  } catch (error) {
    log("rateLimit", errorCode(error));
    narrator = undefined;
  }

  let step = "getActiveSeason";
  let itinerary: Itinerary;
  const steps: ConciergeStep[] = [];
  try {
    const seasonId = await deps.getActiveSeasonId();
    if (!seasonId)
      return { status: 400, fieldErrors: {}, formError: NO_SEASON };

    step = "getSource";
    const source = withReviewCache(deps.getSource());

    // Chips are whole tags; free-text keywords match single tag words.
    step = "getSeasonalCafes";
    const tagTerms = [...moods, ...flavors, ...extractKeywords(prompt)];
    const seasonal = await getSeasonalCafes(source, {
      seasonId,
      tags: tagTerms,
    });
    steps.push({
      tool: "getSeasonalCafes",
      detail: seasonal.fallback
        ? `No café matched ${listOrNone(tagTerms)}; using all ${plural(seasonal.cafes.length, "live café")}.`
        : `${plural(seasonal.cafes.length, "café")} matched ${listOrNone(tagTerms)}.`,
    });

    step = "searchCafeReviews";
    const keywords = extractKeywords([...moods, ...flavors, prompt].join(" "));
    const { reviews } = await searchCafeReviews(source, {
      cafeIds: seasonal.cafes.map((c) => c.id),
      keywords,
    });
    const matched = reviews.filter((r) => r.matched);
    steps.push({
      tool: "searchCafeReviews",
      detail:
        keywords.length > 0
          ? `${matched.length} of ${plural(reviews.length, "note")} mention ${keywords.join(", ")}.`
          : `Read ${plural(reviews.length, "note")}; no keywords to match.`,
    });

    step = "calculateRouteOrder";
    const scored: RouteCafe[] = seasonal.cafes.map((cafe) => ({
      id: cafe.id,
      name: cafe.name,
      latitude: cafe.latitude,
      longitude: cafe.longitude,
      score: scoreCafe({
        avgRating: cafe.avgRating,
        matchingNotes: matched.filter((r) => r.cafeId === cafe.id).length,
        tagOverlap: tagOverlap(cafe.tags, tagTerms),
      }),
      citation: citationFor(cafe.id, reviews, cafe.avgRating),
    }));
    const kept = pruneToBudget(topCandidates(scored), timeBudget, mode);
    itinerary = {
      ...calculateRouteOrder({ cafes: kept, mode }),
      timeBudget,
      mode,
    };
    steps.push({
      tool: "calculateRouteOrder",
      detail:
        itinerary.stops.length > 0
          ? `${itinerary.stops.map((s) => s.name).join(" → ")} · ${itinerary.totalKm.toFixed(1)} km · ${Math.round(itinerary.totalMinutes)} min by ${mode}.`
          : "No live cafés to route this season.",
    });
  } catch (error) {
    log(step, errorCode(error));
    return { status: 500, formError: FAILED };
  }

  return {
    status: 200,
    steps,
    itinerary,
    narrative: await narrate(narrator, log, {
      prompt,
      moods,
      flavors,
      itinerary,
    }),
  };
}

/** At most `max` code points, ending in `…` when cut. */
function clip(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max
    ? text
    : `${chars
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`;
}

async function narrate(
  narrator: ConciergeNarrator | undefined,
  log: (step: string, code: string | undefined) => void,
  input: NarrateInput
): Promise<string | null> {
  if (!narrator || input.itinerary.stops.length === 0) return null;
  try {
    const text = await narrator.narrate(structuredClone(input));
    return clip(text.trim(), NARRATIVE_MAX) || null;
  } catch (error) {
    log("narrate", errorCode(error));
    return null;
  }
}
